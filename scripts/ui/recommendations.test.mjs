// Rules behind the Recommendations page (src/lib/recommendationFeed.mjs, recommendationSignals.js).
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/ui/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { conflictReason, departmentKind, FILTERS, inFilter, KINDS, latestVotes, mixReasons, pickedFrom, readFeedState, writeFeedState } from "../../src/lib/recommendationFeed.mjs";
import { recommendationVotes, saveRecommendationVote } from "../../src/lib/recommendationSignals.js";

const items = (kind, ...ids) => ids.map((documentId) => ({ documentId, kind }));
const ids = (list) => list.map((i) => i.documentId).join("");

test("reasons take turns, a document appears once, and thumbs-down documents never", () => {
  const lists = [items("related", "a", "b", "c"), items("conflict", "a", "d"), [], items("work", "e", "f")];
  assert.equal(ids(mixReasons(lists)), "adebfc");
  assert.equal(mixReasons(lists)[0].kind, "related");
  assert.equal(ids(mixReasons(lists, { limit: 2 })), "ad");
  assert.equal(ids(mixReasons(lists, { hidden: new Set(["a", "e"]) })), "bdfc");
  assert.deepEqual(mixReasons([[], []]), []);
});

test("every reason belongs to a filter", () => {
  const keys = FILTERS.map(([key]) => key);
  for (const [kind, { filter }] of Object.entries(KINDS)) {
    assert.ok(keys.includes(filter), kind);
    assert.ok(inFilter({ kind }, "all") && inFilter({ kind }, filter));
  }
  assert.equal(inFilter({ kind: "trending" }, "conflicts"), false);
});

test("the newest vote counts", () => {
  const votes = latestVotes([{ documentId: "a", type: "recommendation_down" }, { documentId: "a", type: "recommendation_up" }, { documentId: "b", type: "recommendation_up" }]);
  assert.deepEqual([...votes], [["a", "down"], ["b", "up"]]);
});

test("a conflict never says which file claims what", () => {
  assert.equal(
    conflictReason("Document A states 18 months, while Document B states annually.", "x.pdf"),
    "May disagree with “x.pdf”, which you opened. One document states 18 months, while the other states annually.",
  );
  assert.equal(conflictReason(null, null), "May disagree with “a document”, which you opened.");
});

test("the banner names only what was used", () => {
  assert.equal(pickedFrom({ viewedThisWeek: 4, savedSearches: 1, votes: 2 }), "Picked for you from 4 documents you viewed this week, your saved search and your feedback. Use the thumbs to tune what you see.");
  assert.match(pickedFrom({ viewedThisWeek: 1 }), /from 1 document you viewed this week\./);
  assert.doesNotMatch(pickedFrom({}), /feedback|saved/);
});

test("the page's URL keeps the view", () => {
  for (const state of [{ view: "personal", query: "a & b", departmentId: "" }, { view: "department", query: "", departmentId: "d" }])
    assert.deepEqual(readFeedState(new URLSearchParams(writeFeedState(state))), state);
  assert.equal(writeFeedState({ view: "personal", query: "", departmentId: "" }), "");
});

test("votes are stored per person and organization, and a new one replaces the old", async () => {
  const calls = [];
  const db = {
    documentInteraction: {
      findMany: async (q) => (calls.push(["find", q.where]), [{ documentId: "d", type: "recommendation_down" }]),
      deleteMany: (q) => ["delete", q.where],
      create: (q) => ["create", q.data],
    },
    $transaction: async (steps) => calls.push(...steps),
  };
  const who = { orgId: "o", userId: "u", db };
  assert.equal((await recommendationVotes(who)).get("d"), "down");
  await saveRecommendationVote({ ...who, documentId: "d", vote: "up" });
  await saveRecommendationVote({ ...who, documentId: "d", vote: null });
  assert.deepEqual(calls.map(([step]) => step), ["find", "delete", "create", "delete"]);
  assert.deepEqual(calls[2][1], { orgId: "o", userId: "u", documentId: "d", type: "recommendation_up" });
  for (const [, where] of [calls[0], calls[1], calls[3]]) assert.deepEqual([where.orgId, where.userId, where.type.in], ["o", "u", ["recommendation_up", "recommendation_down"]]);
});

test("one person's visits are popular, not trending", () => {
  assert.equal(departmentKind(1), "popular");
  assert.equal(departmentKind(2), "trending");
});
