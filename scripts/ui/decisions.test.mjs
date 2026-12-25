// Rules behind the Decisions page (src/lib/decisionList.mjs, decisionLessons.js).
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/ui/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { decisionDate, decisionsCsv, listTotal, readDecisionState, STATUS_STYLE, writeDecisionState } from "../../src/lib/decisionList.mjs";
import { STATUS_ORDER } from "../../src/lib/decisionStatus.js";
import { readLessonFields } from "../../src/lib/decisionLessons.js";

const defaults = readDecisionState(new URLSearchParams());

test("the page's URL keeps the filters and ignores bad values", () => {
  const state = { query: "a & b", departmentId: "d", projectId: "p", status: "reversed", sort: "oldest", page: 3, decisionId: "x" };
  assert.deepEqual(readDecisionState(new URLSearchParams(writeDecisionState(state))), state);
  assert.equal(writeDecisionState(defaults), "");
  assert.deepEqual(readDecisionState(new URLSearchParams("status=held&sort=bad&page=-2")), defaults);
});

test("every outcome has a colour", () => {
  for (const status of STATUS_ORDER) assert.ok(STATUS_STYLE[status]?.tone && STATUS_STYLE[status].dot, status);
});

test("the count follows the outcome filter; searches and the review queue count what came back", () => {
  const data = { decisions: [1, 2], summary: { total: 40, active: 30, reversed: 4, superseded: 6 } };
  const total = (patch) => listTotal({ ...defaults, ...patch }, data);
  assert.deepEqual([total({}), total({ status: "reversed" }), total({ query: "x" }), total({ status: "pending" })], [40, 4, 2, 2]);
});

test("a decision without a date shows when it was captured", () => {
  assert.deepEqual(decisionDate({ decidedAt: "2026-12-09", createdAt: "2026-12-10" }), ["Decided", "2026-12-09"]);
  assert.deepEqual(decisionDate({ decidedAt: null, createdAt: "2026-12-10" }), ["Captured", "2026-12-10"]);
});

test("the export is safe to open in a spreadsheet and leaves out unpublished lessons", () => {
  const row = { statement: '=HYPERLINK("x")', rationale: "one, two", status: "superseded", createdAt: "2026-12-10T10:00:00Z", filename: "a.pdf" };
  const [head, first, second] = decisionsCsv([
    { ...row, lesson: { status: "draft", whatHappened: "secret" } },
    { ...row, lesson: { status: "published", whatHappened: "learned" } },
  ]).split("\r\n");
  assert.ok(head.startsWith("\uFEFFDecision,Rationale,Outcome"));
  assert.ok(first.startsWith(`"'=HYPERLINK(""x"")","one, two",Superseded,`) && first.includes("2026-12-10"), first);
  assert.ok(!first.includes("secret") && second.endsWith(",learned"));
});

test("lesson fields are trimmed, and only those sent are changed", () => {
  assert.deepEqual(readLessonFields({ topic: " T ", whatWorked: "", status: "published", orgId: "x" }), { topic: "T", whatWorked: null });
  assert.equal(readLessonFields({ topic: "x".repeat(500) }).topic.length, 200);
});
