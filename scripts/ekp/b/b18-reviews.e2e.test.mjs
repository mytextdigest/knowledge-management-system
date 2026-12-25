// B-18 (E25): review policies, the periodic review scan, the reviewer's inbox
// and the three outcomes, through the real routes and job code inside one
// rolled-back transaction.   EKP_DB_TESTS=1 npm run ekp:b:e2e
import test from "node:test";
import assert from "node:assert/strict";
import { inRolledBackTransaction, as, call, client } from "./route-harness/db.mjs";

const RUN = process.env.EKP_DB_TESTS === "1";
process.env.KMS_NOTIFICATION_EMAIL_ENABLED = "false";
const DAY = 86400000;
const now = new Date();
const ago = (d) => new Date(now.getTime() - d * DAY);

test("review policies, scan, inbox and outcomes", { skip: !RUN }, async () => {
  const policiesRoute = await import("../../../src/app/api/org/[orgId]/review-policies/route.js");
  const policyRoute = await import("../../../src/app/api/org/[orgId]/review-policies/[policyId]/route.js");
  const reviewsRoute = await import("../../../src/app/api/org/[orgId]/reviews/route.js");
  const outcomeRoute = await import("../../../src/app/api/org/[orgId]/reviews/[reviewId]/outcome/route.js");
  const { scanDueReviews } = await import("../../../src/lib/governance/reviewScan.js");
  const countsRoute = await import("../../../src/app/api/org/[orgId]/task-counts/route.js");

  await inRolledBackTransaction(async (db) => {
    const tag = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    const org = await db.organization.create({ data: { name: `b18-${tag}` } });
    const eng = await db.department.create({ data: { orgId: org.id, name: `Eng ${tag}` } });
    const fin = await db.department.create({ data: { orgId: org.id, name: `Fin ${tag}` } });
    const otherOrgDept = await db.department.create({ data: { orgId: (await db.organization.create({ data: { name: `x-${tag}` } })).id, name: "X" } });
    const users = {};
    for (const [name, role] of [["super", "super_admin"], ["owner", "employee"], ["other", "employee"], ["deptadmin", "dept_admin"]]) {
      users[name] = await db.user.create({ data: { email: `${name}-${tag}@contoso.test`, emailVerified: true } });
      await db.organizationMember.create({ data: { orgId: org.id, userId: users[name].id, role } });
    }
    const doc = (name, departmentId, extra = {}) => db.document.create({ data: {
      filename: `${name}.pdf`, userId: users.owner.id, ownerId: users.owner.id, orgId: org.id, scope: "repository",
      departmentId, lifecycle: "published", status: "ready", createdAt: ago(400), ...extra,
    } });
    const engDoc = await doc("eng", eng.id);
    const engDoc2 = await doc("eng2", eng.id);
    const engDoc3 = await doc("eng3", eng.id);
    const finDoc = await doc("fin", fin.id);

    // Only super admins create policies; departments must belong to the org.
    const policyBody = { name: "Engineering annual", intervalDays: 365, reviewerType: "owner", escalateAfterDays: 7, departmentIds: [eng.id], categories: [] };
    as(users.deptadmin.email);
    assert.equal((await call(policiesRoute.POST, { method: "POST", params: { orgId: org.id }, body: policyBody })).status, 403);
    as(users.super.email);
    assert.equal((await call(policiesRoute.POST, { method: "POST", params: { orgId: org.id }, body: { ...policyBody, departmentIds: [otherOrgDept.id] } })).status, 400);
    const created = await call(policiesRoute.POST, { method: "POST", params: { orgId: org.id }, body: policyBody });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const policyId = created.body.id;

    // Turned off: the scan creates nothing.
    assert.equal((await call(policyRoute.PATCH, { method: "PATCH", params: { orgId: org.id, policyId }, body: { active: false } })).status, 200);
    assert.equal((await scanDueReviews({ db: client, orgId: org.id, now })).created, 0);
    // Back on: only the Engineering documents (scoped policy) get a review, for their owner.
    assert.equal((await call(policyRoute.PATCH, { method: "PATCH", params: { orgId: org.id, policyId }, body: { active: true, intervalDays: 180 } })).status, 200);
    assert.equal(await db.auditLog.count({ where: { orgId: org.id, action: "review.policy_changed", entityId: policyId } }), 3);
    const scan = await scanDueReviews({ db: client, orgId: org.id, now });
    assert.equal(scan.created, 3, JSON.stringify(scan));
    assert.equal(await db.reviewRecord.count({ where: { documentId: finDoc.id } }), 0);
    assert.equal((await scanDueReviews({ db: client, orgId: org.id, now })).created, 0, "never a second open review");

    // Sidebar badges: the owner has 3 reviews waiting; Needs Review counts are for super admins only.
    as(users.owner.email);
    const counts = (await call(countsRoute.GET, { params: { orgId: org.id } })).body;
    assert.deepEqual(counts, { approvals: 0, reviews: 3, needsReview: 0 });

    // Inbox: mine=1 shows only the caller's reviews, even for an admin; documentId narrows to one.
    as(users.owner.email);
    let r = await call(reviewsRoute.GET, { params: { orgId: org.id } });
    assert.equal(r.body.items.length, 3);
    as(users.super.email);
    assert.equal((await call(reviewsRoute.GET, { params: { orgId: org.id } })).body.items.length, 3, "admins see all by default");
    // (the harness Request URL has no query, so mine/documentId are checked with a direct request below)
    const get = (email, query) => { as(email); return reviewsRoute.GET(new Request(`http://localhost/x?${query}`), { params: Promise.resolve({ orgId: org.id }) }).then((res) => res.json()); };
    assert.equal((await get(users.super.email, "mine=1")).items.length, 0);
    const one = await get(users.owner.email, `mine=1&documentId=${engDoc.id}`);
    assert.equal(one.items.length, 1);
    const reviewId = one.items[0].id;

    // Outcomes: only the reviewer (or a super admin); a reason is required except for "still valid".
    as(users.other.email);
    assert.equal((await call(outcomeRoute.POST, { method: "POST", params: { orgId: org.id, reviewId }, body: { outcome: "valid" } })).status, 403);
    as(users.owner.email);
    assert.equal((await call(outcomeRoute.POST, { method: "POST", params: { orgId: org.id, reviewId }, body: { outcome: "update" } })).status, 400);
    assert.equal((await call(outcomeRoute.POST, { method: "POST", params: { orgId: org.id, reviewId }, body: { outcome: "valid" } })).status, 200);
    const valid = await db.document.findUnique({ where: { id: engDoc.id } });
    assert.ok(valid.lastReviewedAt && valid.nextReviewAt > now, "still valid sets the next review date");

    const [rUpdate] = (await get(users.owner.email, `mine=1&documentId=${engDoc2.id}`)).items;
    as(users.owner.email);
    assert.equal((await call(outcomeRoute.POST, { method: "POST", params: { orgId: org.id, reviewId: rUpdate.id }, body: { outcome: "update", note: "Section 3 is out of date." } })).status, 200);
    assert.equal((await db.document.findUnique({ where: { id: engDoc2.id } })).lifecycle, "draft", "needs update returns the document to draft");

    const [rRetire] = (await get(users.owner.email, `mine=1&documentId=${engDoc3.id}`)).items;
    as(users.owner.email);
    assert.equal((await call(outcomeRoute.POST, { method: "POST", params: { orgId: org.id, reviewId: rRetire.id }, body: { outcome: "retire", note: "Replaced by the new SOP." } })).status, 200);
    const told = await db.notification.findMany({ where: { orgId: org.id, userId: users.owner.id, title: { in: ["Document update requested", "Document retirement recommended"] } }, orderBy: { title: "asc" } });
    assert.match(told[0].body, /Reason: Replaced by the new SOP\.$/);
    assert.match(told[1].body, /needs updating\. Reason: Section 3 is out of date\.$/);
    assert.equal((await db.document.findUnique({ where: { id: engDoc3.id } })).lifecycle, "published", "retire only recommends; a decommission workflow decides");
    assert.equal(await db.reviewRecord.count({ where: { orgId: org.id, status: "pending" } }), 0);
    assert.equal(await db.auditLog.count({ where: { orgId: org.id, action: "review.completed" } }), 3);

    // My Tasks: finished reviews on their own, latest first; "upcoming" adds what is due within 30 days.
    const done = await get(users.owner.email, "mine=1&status=completed");
    assert.deepEqual([done.total, done.items[0].id], [3, rRetire.id]);
    const soon = await doc("soon", eng.id, { nextReviewAt: new Date(now.getTime() + 11 * DAY) });
    await doc("later", eng.id, { nextReviewAt: new Date(now.getTime() + 40 * DAY) });
    await doc("someone else's", eng.id, { ownerId: users.other.id, nextReviewAt: new Date(now.getTime() + 5 * DAY) });
    const upcoming = (await get(users.owner.email, "mine=1&upcoming=1")).upcoming;
    assert.deepEqual(upcoming.map((u) => [u.id, u.documentId, u.policy.name]), [[null, soon.id, "Engineering annual"]]);
    assert.equal((await get(users.owner.email, "mine=1")).upcoming, undefined);

    // Only its reviewer can start it early, and starting twice gives the same review.
    const start = (email, documentId) => { as(email); return call(reviewsRoute.POST, { method: "POST", params: { orgId: org.id }, body: { documentId } }); };
    assert.equal((await start(users.super.email, soon.id)).status, 409);
    assert.equal((await start(users.owner.email, finDoc.id)).status, 409, "no policy covers it");
    assert.equal((await start(users.owner.email, "bad id!")).status, 400);
    const started = await start(users.owner.email, soon.id);
    assert.equal(started.status, 201, JSON.stringify(started.body));
    assert.equal((await start(users.owner.email, soon.id)).body.id, started.body.id);
    assert.equal((await get(users.owner.email, "mine=1&upcoming=1")).upcoming.length, 0);
    assert.equal((await scanDueReviews({ db: client, orgId: org.id, now })).created, 0, "the scan doesn't add a second one");
    as(users.owner.email);
    assert.equal((await call(outcomeRoute.POST, { method: "POST", params: { orgId: org.id, reviewId: started.body.id }, body: { outcome: "valid" } })).status, 200);
    assert.ok((await db.document.findUnique({ where: { id: soon.id } })).nextReviewAt > new Date(now.getTime() + 170 * DAY));
  });
});

test("My Tasks approvals: open ones by waiting time, finished ones latest first, own organization only", { skip: !RUN }, async () => {
  const tasksRoute = await import("../../../src/app/api/org/[orgId]/workflow-tasks/route.js");
  await inRolledBackTransaction(async (db) => {
    const tag = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    const me = await db.user.create({ data: { email: `me-${tag}@contoso.test`, emailVerified: true } });
    const sender = await db.user.create({ data: { email: `sender-${tag}@contoso.test`, emailVerified: true } });
    const orgs = [];
    for (const n of [1, 2]) {
      const org = await db.organization.create({ data: { name: `inbox${n}-${tag}` } });
      await db.organizationMember.create({ data: { orgId: org.id, userId: me.id, role: "employee" } });
      const definition = await db.workflowDefinition.create({ data: { orgId: org.id, name: "Publish", stages: { create: [{ position: 1, name: "Check" }, { position: 2, name: "Sign off" }] } }, include: { stages: true } });
      orgs.push({ org, definition });
    }
    const task = async ({ org, definition }, name, status, created, decided, comment) => {
      const document = await db.document.create({ data: { filename: name, userId: sender.id, orgId: org.id, scope: "repository" } });
      const instance = await db.workflowInstance.create({ data: { orgId: org.id, documentId: document.id, definitionId: definition.id, submittedById: sender.id } });
      const row = await db.workflowTask.create({ data: { instanceId: instance.id, stageId: definition.stages.find((s) => s.position === 1).id, assigneeId: me.id, status, createdAt: ago(created), decidedAt: decided == null ? null : ago(decided) } });
      if (comment) await db.workflowDecision.create({ data: { instanceId: instance.id, taskId: row.id, actorId: me.id, action: "reject", comment } });
    };
    await task(orgs[0], "new.pdf", "pending", 1);
    await task(orgs[0], "old.pdf", "pending", 9);
    await task(orgs[0], "gone.pdf", "cancelled", 9, null);
    await task(orgs[0], "first.pdf", "approved", 9, 5);
    await task(orgs[0], "last.pdf", "rejected", 9, 2, "Wrong dates");
    await task(orgs[1], "other-org.pdf", "pending", 9);
    const get = async (status) => { as(me.email); return (await tasksRoute.GET(new Request(`http://localhost/x?status=${status}`), { params: Promise.resolve({ orgId: orgs[0].org.id }) })).json(); };
    const names = (r) => r.items.map((t) => t.instance.document.filename);
    const open = await get("pending");
    assert.deepEqual([names(open), open.total, open.pendingCount], [["old.pdf", "new.pdf"], 2, 2]);
    assert.equal(open.items[0].instance.definition._count.stages, 2);
    assert.equal(open.items[0].instance.submittedBy.email, sender.email);
    const done = await get("completed");
    assert.deepEqual([names(done), done.total, done.pendingCount], [["last.pdf", "first.pdf", "gone.pdf"], 3, 2]);
    assert.equal(done.items[0].decisions[0].comment, "Wrong dates");
    assert.equal((await get("all")).total, 5);
  });
});
