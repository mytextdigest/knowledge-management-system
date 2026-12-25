// Rules behind the My Tasks page (src/lib/taskList.mjs, governance/upcomingReviews.js).
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/ui/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { approvalEffect, documentOptions, dueIn, outcome, readTaskState, sortOptions, sortTasks, writeTaskState } from "../../src/lib/taskList.mjs";
import { validateNotificationInput, withReason } from "../../src/lib/notifications/types.mjs";
import { plannedReview } from "../../src/lib/governance/upcomingReviews.js";

const defaults = readTaskState(new URLSearchParams());

test("the page's URL keeps the view and ignores bad values", () => {
  const state = { tab: "reviews", status: "completed", documentId: "d", sort: "name", page: 2 };
  assert.deepEqual(readTaskState(new URLSearchParams(writeTaskState(state))), state);
  assert.equal(writeTaskState(defaults), "");
  assert.deepEqual(readTaskState(new URLSearchParams("tab=x&status=x&sort=x&page=-1")), defaults);
  assert.equal(readTaskState(new URLSearchParams("tab=reviews")).tab, "reviews"); // links from elsewhere in the app
});

test("open tasks come first, the longest waiting or next due on top; finished ones latest first", () => {
  const items = [
    { id: "done-old", status: "approved", createdAt: "2026-01-01", decidedAt: "2026-02-01", document: { filename: "a" } },
    { id: "new", status: "pending", createdAt: "2026-05-02", document: { filename: "doc 10" } },
    { id: "done-new", status: "valid", dueAt: "2026-01-01", completedAt: "2026-03-01", document: { filename: "b" } },
    { id: "old", status: "pending", dueAt: "2026-05-01", createdAt: "2026-06-01", document: { filename: "doc 2" } },
  ];
  const ids = (sort) => sortTasks(items, sort).map((t) => t.id);
  assert.deepEqual(ids(""), ["old", "new", "done-new", "done-old"]);
  assert.deepEqual(ids("newest"), ["new", "old", "done-new", "done-old"]);
  assert.deepEqual(ids("name"), ["old", "new", "done-old", "done-new"]);
});

test("only reviews are ordered by due date", () => {
  assert.equal(sortOptions({ tab: "reviews", status: "pending" })[0][1], "Sort: Due date");
  assert.equal(sortOptions({ tab: "approvals", status: "pending" })[0][1], "Sort: Longest waiting");
});

test("due dates count calendar days", () => {
  const now = new Date(2026, 11, 12, 23, 30);
  const label = (...day) => dueIn(new Date(...day), now);
  assert.deepEqual([label(2026, 11, 23), label(2027, 0, 8)].map((d) => [d.label, d.tone]), [["in 11 days", "amber"], ["in 27 days", "gray"]]);
  assert.equal(label(2026, 11, 12, 1).label, "Due today");
  assert.equal(label(2026, 11, 13, 0, 5).label, "in 1 day");
  assert.deepEqual([label(2026, 11, 11).label, label(2026, 11, 11).tone], ["1 day overdue", "red"]);
});

test("each document is offered once, and a selected one is kept", () => {
  const items = [{ document: { id: "b", filename: "B" } }, { document: { id: "a", filename: "A" } }, { document: { id: "b", filename: "B" } }];
  assert.deepEqual(documentOptions(items, "gone"), [["a", "A"], ["b", "B"], ["gone", "Selected document"]]);
});

test("approving says what it does", () => {
  const task = (position, kind, targetLifecycle, approvalMode = "any") => ({ stage: { position, approvalMode }, instance: { targetLifecycle, definition: { kind, _count: { stages: 2 } } } });
  assert.match(approvalEffect(task(1, "publish")), /next stage/);
  assert.match(approvalEffect(task(2, "publish")), /approving publishes/);
  assert.match(approvalEffect(task(2, "publish", null, "all")), /final approval in it publishes/);
  assert.match(approvalEffect(task(2, "decommission", "archived")), /archives/);
  assert.match(approvalEffect(task(2, "decommission", "retired")), /retires/);
  for (const status of ["approved", "changes_requested", "rejected", "cancelled", "valid", "update", "retire"]) assert.notEqual(outcome(status).label, status);
});

test("a coming review follows the scan's rules: first matching policy, its reviewer, its date", () => {
  const day = (n) => new Date(Date.UTC(2026, 0, 1 + n));
  const policy = (id, extra) => ({ id, active: true, departmentIds: [], categories: [], intervalDays: 100, reviewerType: "owner", ...extra });
  const doc = { ownerId: "me", departmentId: "eng", category: "SOPs", createdAt: day(0), lastReviewedAt: null, nextReviewAt: null, stewards: [{ userId: "steward" }] };
  const plan = (d, policies, userId = "me", until = day(120)) => plannedReview({ ...doc, ...d }, policies, { userId, until });
  assert.deepEqual(plan({}, [policy("a")]).dueAt, day(100));
  assert.deepEqual(plan({ lastReviewedAt: day(10) }, [policy("a")]).dueAt, day(110));
  assert.deepEqual(plan({ nextReviewAt: day(5) }, [policy("a")]).dueAt, day(5));
  assert.equal(plan({ lastReviewedAt: day(30) }, [policy("a")]), null); // too far away
  assert.equal(plan({}, [policy("a")], "steward"), null);
  assert.equal(plan({}, [policy("s", { reviewerType: "steward" }), policy("a")]), null); // the first one applies
  assert.equal(plan({}, [policy("fin", { departmentIds: ["fin"] }), policy("a")]).policy.id, "a");
});

test("a notification carries the reason, and a long one doesn't stop it being sent", () => {
  assert.equal(withReason("Sent back.", "  Fix the dates "), "Sent back. Reason: Fix the dates");
  assert.equal(withReason("Approved.", "Thanks", "Comment"), "Approved. Comment: Thanks");
  assert.equal(withReason("Approved.", undefined), "Approved.");
  const body = withReason("Sent back.", "x".repeat(2000));
  assert.equal(validateNotificationInput({ orgId: "o", userIds: ["u"], type: "workflow.decided", title: "T", body }), null);
});
