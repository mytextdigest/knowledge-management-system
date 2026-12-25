// Rules behind the Knowledge Repository page (src/lib/repository/listing.mjs).
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/ui/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  allowedTransitions, categoryCounts, categoryWhere, documentPermissions, resolveSort, sortDocuments, sortOrderBy,
} from "../../src/lib/repository/listing.mjs";
import {
  attentionReasons, documentConfidence, documentDepartment, documentReadiness, fileBadge, hasFile,
} from "../../src/components/repository/documentDisplay.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ids = (docs) => docs.map((d) => d.id).join("");

test("sort: best match while searching, newest otherwise, unknown values ignored", () => {
  assert.equal(resolveSort("", true), "relevance");
  assert.equal(resolveSort("", false), "newest");
  assert.equal(resolveSort("relevance", false), "newest");
  assert.equal(resolveSort("name", true), "name");
  assert.equal(resolveSort("filename; drop", false), "newest");
});

test("sort: names ignore case and read numbers; missing confidence goes last; ties are stable", () => {
  const doc = (id, filename, categoryConfidence, day) => ({ id, filename, categoryConfidence, createdAt: `2026-01-0${day}` });
  const docs = [doc("a", "Zebra.pdf", null, 1), doc("b", "apple 10.pdf", 0.5, 3), doc("c", "Apple 2.pdf", 0.9, 2), doc("d", "zebra.pdf", 0, 2)];
  assert.equal(ids(sortDocuments(docs, "name")), "cbad");
  assert.equal(ids(sortDocuments(docs, "confidence")), "cbda");
  assert.equal(ids(sortDocuments(docs, "newest")), "bcda");
  assert.equal(ids(sortDocuments(docs, "oldest")), "acdb");
  assert.equal(ids(docs), "abcd", "the input is untouched");
  assert.equal(sortOrderBy("name"), null);
  assert.deepEqual(sortOrderBy("newest")[0], { createdAt: "desc" });
});

test("categories: taxonomy order, null counted as Uncategorized and last", () => {
  assert.deepEqual(
    categoryCounts([{ category: null, count: 2 }, { category: "SOPs", count: 1 }, { category: "Legacy", count: 3 }, { category: "Policies", count: 4 }]),
    [{ name: "Policies", count: 4 }, { name: "SOPs", count: 1 }, { name: "Legacy", count: 3 }, { name: "Uncategorized", count: 2 }],
  );
  assert.deepEqual(categoryWhere("Uncategorized"), { category: null });
  assert.deepEqual(categoryWhere("SOPs"), { category: "SOPs" });
});

test("permissions match the update endpoints", () => {
  const doc = { scope: "repository", orgId: "o", departmentId: "d1", user: { id: "author" } };
  const can = documentPermissions;
  const none = { classify: false, reviewDuplicates: false, reviewProjects: false, lifecycleRole: null };
  assert.deepEqual(can(doc, { userId: "x", role: "member" }), none);
  assert.deepEqual(can(doc, { userId: "x", role: "guest", adminDeptIds: ["d1"] }), none);
  assert.deepEqual(can(doc, { userId: "author", role: "member" }), { classify: true, reviewDuplicates: true, reviewProjects: true, lifecycleRole: null });
  assert.equal(can(doc, { userId: "x", role: "super_admin" }).lifecycleRole, "super_admin");
  assert.equal(can(doc, { userId: "x", role: "dept_admin", adminDeptIds: ["d1"] }).lifecycleRole, "dept_admin");
  assert.equal(can(doc, { userId: "x", role: "dept_admin", adminDeptIds: ["d2"] }).lifecycleRole, null);
  assert.equal(can({ ...doc, departmentId: null }, { userId: "x", role: "dept_admin", adminDeptIds: ["d1"] }).classify, false);
  const deptAdmin = can(doc, { userId: "x", role: "dept_admin", adminDeptIds: ["d1"] });
  assert.ok(deptAdmin.classify && deptAdmin.reviewDuplicates);
  assert.equal(can(doc, { userId: "x", role: "dept_admin", adminDeptIds: ["d2"] }).reviewDuplicates, false);
  // A project's document: its department comes from the project, and it has no lifecycle to change.
  const inProject = { scope: "project", orgId: null, departmentId: null, project: { departmentId: "d1" }, user: { id: "author" } };
  assert.equal(can(inProject, { userId: "x", role: "dept_admin", adminDeptIds: ["d1"] }).classify, true);
  assert.equal(can(inProject, { userId: "x", role: "super_admin" }).lifecycleRole, null);
});

test("the status menu mirrors the lifecycle endpoint", () => {
  const source = read("src/app/api/documents/[id]/lifecycle/route.js");
  const table = Function(`return ${source.match(/const ALLOWED_TRANSITIONS = (\{[\s\S]*?\n\});/)[1]}`)();
  for (const state of ["draft", "in_review", "published", "archived", "retired"])
    for (const role of ["super_admin", "dept_admin", "member", null])
      assert.deepEqual(
        allowedTransitions(state, role),
        Object.entries(table[state] || {}).filter(([, roles]) => roles.includes(role)).map(([s]) => s),
        `${state} as ${role}`,
      );
});

test("display: project department, pending confidence, readiness and attention", () => {
  assert.equal(documentDepartment({ project: { department: { id: "d", name: "Finance" } } }).name, "Finance");
  assert.equal(documentDepartment({}).name, "Org-wide");
  assert.deepEqual(documentConfidence({ classificationStatus: "pending_classification", categoryConfidence: 0.9 }), { pending: true, percent: null });
  assert.deepEqual(documentConfidence({ classificationStatus: "published", categoryConfidence: 0.856 }), { pending: false, percent: 86 });
  assert.equal(documentConfidence({ classificationStatus: "published", categoryConfidence: null }).percent, null);
  assert.equal(documentReadiness({ status: "ready" }).label, "Ready");
  assert.equal(documentReadiness({ status: "queued" }).label, "Processing");
  assert.equal(documentReadiness({ status: "ocr_failed" }).label, "Failed");
  assert.equal(fileBadge({ filename: "deck.pptx", contentType: "file" }), "PPTX");
  assert.equal(hasFile({ contentType: "asset" }), false);
  assert.deepEqual(attentionReasons({ classificationStatus: "published" }), []);
  assert.deepEqual(attentionReasons({ duplicatesAsDocument: [{}], lifecycleSuggestion: "archived" }), ["Possible duplicate", "May be outdated"]);
});

test("only super admins get the numbers bar, on the page and from the API", () => {
  assert.match(read("src/app/api/org/[orgId]/repository/stats/route.js"), /!isSuperAdmin\(role\)\) return NextResponse\.json\(\{ error: "Forbidden" \}, \{ status: 403 \}\)/);
  assert.match(read("src/app/(app)/org/[orgId]/repository/page.jsx"), /\{isSuperAdmin \? <RepositoryStats stats=\{stats\} \/> : null\}/);
});

test("stats use the listing's access rule; clicks report the search rank", () => {
  assert.match(read("src/app/api/org/[orgId]/repository/stats/route.js"), /repositoryAccessWhere\(/);
  assert.match(read("src/app/(app)/org/[orgId]/repository/page.jsx"), /rank: document\.searchRank/);
});
