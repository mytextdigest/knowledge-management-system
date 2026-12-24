// Rules behind the Experts page (src/lib/experts).
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/ui/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { expertDirectory } from "../../src/lib/experts/directory.js";
import {
  confirmationFor, exampleTopics, groupExperts, personStatus, readExpertsState, scorePercent, sortPeople, writeExpertsState,
} from "../../src/lib/experts/people.mjs";

const row = (id, topicId, score, extra = {}) => ({ id, name: null, email: `${id}@x.test`, topicId, topic: `Topic ${topicId}`, score, source: "inferred", documentCount: 1, ...extra });

test("rows become one entry per person; the score is their best topic's", () => {
  const [a, b] = groupExperts([row("b", "t1", 2), row("a", "t1", 0.5), row("a", "t2", 1.5, { documentCount: 3 })]).reverse();
  assert.deepEqual([a.id, a.score, a.documentCount, a.topics.map((t) => t.topicId)], ["a", 1.5, 4, ["t2", "t1"]]);
  assert.deepEqual([b.id, b.score, b.topics.length], ["b", 2, 1]);
});

test("who may confirm: yourself once, others only with the right, never twice", () => {
  const mine = { viewerUserId: "a", mayConfirm: true };
  assert.equal(confirmationFor(row("a", "t", 1), mine), "self_confirmed");
  assert.equal(confirmationFor(row("a", "t", 1, { source: "admin_confirmed" }), mine), null, "would downgrade an admin's confirmation");
  assert.equal(confirmationFor(row("b", "t", 1, { source: "self_confirmed" }), mine), "admin_confirmed");
  assert.equal(confirmationFor(row("b", "t", 1, { source: "admin_confirmed" }), mine), null);
  assert.equal(confirmationFor(row("b", "t", 1), { viewerUserId: "a", mayConfirm: false }), null);
});

test("status tells partly confirmed people apart", () => {
  const topics = (...sources) => sources.map((source) => ({ source }));
  assert.equal(personStatus(topics("inferred")).label, "Suggested · needs review");
  assert.equal(personStatus(topics("admin_confirmed", "self_confirmed")).label, "Confirmed expert");
  assert.equal(personStatus(topics("admin_confirmed", "inferred")).label, "Confirmed expert · 1 of 2 topics");
  assert.equal(personStatus(topics("self_confirmed")).label, "Self-confirmed");
});

test("sorting, the score bar and the example searches", () => {
  const people = groupExperts([row("a", "t1", 3), row("b", "t1", 1), row("b", "t2", 1, { documentCount: 5 })]);
  const ids = (sort) => sortPeople(people, sort).map((p) => p.id).join("");
  assert.deepEqual(["score", "topics", "documents", "name"].map(ids), ["ab", "ba", "ba", "ab"]);
  assert.deepEqual([scorePercent(0.5, 0.5), scorePercent(3, 3), scorePercent(1, 4)], [50, 100, 25]);
  assert.deepEqual(exampleTopics(people), ["Topic t1", "Topic t2"]);
  assert.deepEqual(exampleTopics([]), []);
});

test("the page's URL keeps the search and ignores bad values", () => {
  const state = { query: "a & b", topicId: "", departmentId: "d", sort: "name" };
  assert.deepEqual(readExpertsState(new URLSearchParams(writeExpertsState(state))), state);
  assert.equal(writeExpertsState({ query: "", topicId: "", departmentId: "", sort: "score" }), "");
  assert.deepEqual(readExpertsState(new URLSearchParams("topicId=t&q=x&sort=bad")), { query: "", topicId: "t", departmentId: "", sort: "score" });
});

test("a department admin may confirm only their department's people on its topics", async () => {
  const calls = [];
  const db = {
    departmentMember: { findMany: async ({ where }) => {
      calls.push(where);
      if (where.role === "admin") return [{ departmentId: "eng" }];
      if (where.departmentId) return [{ userId: "b", departmentId: "eng" }];
      return [{ userId: "b", department: { name: "Engineering" } }];
    } },
    topic: { findMany: async () => [
      { id: "t1", project: null, topicDocuments: [{ document: { departmentId: "eng" } }] },
      { id: "t2", project: null, topicDocuments: [{ document: { departmentId: "fin" } }] },
    ] },
    organizationMember: { findMany: async () => [{ userId: "b", role: "employee" }] },
  };
  const rows = [row("b", "t1", 2), row("b", "t2", 1), row("c", "t1", 1)];
  const [b, c] = await expertDirectory({ orgId: "o", viewerUserId: "me", role: "dept_admin", rows, db });
  assert.deepEqual(b.topics.map((t) => t.confirmAs), ["admin_confirmed", null]);
  assert.equal(c.topics[0].confirmAs, null, "not in the admin's department");
  assert.deepEqual([b.role, b.departments, b.topics[0].canDismiss], ["employee", ["Engineering"], false]);
  assert.ok(calls.some((where) => where.department?.members?.some.userId === "me"), "only shared departments are shown");

  const seen = async (role) => (await expertDirectory({ orgId: "o", viewerUserId: "me", role, rows, db })).flatMap((p) => p.topics.map((t) => t.confirmAs));
  assert.deepEqual(await seen("super_admin"), ["admin_confirmed", "admin_confirmed", "admin_confirmed"]);
  assert.deepEqual(await seen("employee"), [null, null, null]);
});
