import test from "node:test";
import {
  validMatchDistance,
  scanSince,
  newMatchIds,
  watchTargets,
  isEventActor,
  addedAcceptedTermIds,
} from "../../../src/lib/watch/policy.mjs";
import { searchUrl } from "../../../src/lib/discovery/filters.mjs";

import assert from "node:assert/strict";
import {
  defaultEmail,
  hourAgo,
  termMatches,
  discoveryScope,
  groupUpdates,
} from "../../../src/lib/watch/policy.mjs";
test("discovery email defaults", () => {
  assert.equal(defaultEmail("watch.document_changed"), true);
  assert.equal(defaultEmail("watch.new_match"), false);
  assert.equal(defaultEmail("saved_search.new_results"), false);
});
test("term matching includes descendants but not deprecated terms", () => {
  assert.equal(
    termMatches(
      { id: "child", ancestorIds: ["parent"], status: "active" },
      "parent",
    ),
    true,
  );
  assert.equal(
    termMatches(
      { id: "child", ancestorIds: ["parent"], status: "deprecated" },
      "parent",
    ),
    false,
  );
});
test("hourly throttle boundary", () =>
  assert.equal(hourAgo(new Date(3600000)).getTime(), 0));

test("discovery scope restricts both branches to org and members to departments", () => {
  const w = discoveryScope("org", "user", false);
  assert.equal(w.lifecycle, "published");
  assert.equal(w.deletedAt, null);
  assert.equal(w.OR[0].orgId, "org");
  assert.equal(w.OR[1].project.orgId, "org");
  assert.equal(w.OR[1].project.department.members.some.userId, "user");
  assert.equal(
    discoveryScope("org", "user", true).OR[1].project.department,
    undefined,
  );
});
test("home groups only matching types in same UTC hour", () => {
  const rows = [
    { id: "a", type: "watch.new_match", createdAt: "2026-12-15T10:01:00Z" },
    { id: "b", type: "watch.new_match", createdAt: "2026-12-15T10:59:00Z" },
    { id: "c", type: "watch.new_match", createdAt: "2026-12-15T11:00:00Z" },
    {
      id: "d",
      type: "watch.document_changed",
      createdAt: "2026-12-15T10:01:00Z",
    },
  ];
  assert.deepEqual(
    groupUpdates(rows).map((x) => x.count),
    [2, 1, 1],
  );
  assert.equal(groupUpdates([]).length, 0);
});

// Regression coverage for the exact helpers used by the event and scan paths.
test("watch lookup is limited to affected document, active terms and ancestors", () => {
  const d = {
    id: "d",
    userId: "owner",
    terms: [
      { termId: "child", term: { status: "active", ancestorIds: ["parent"] } },
      { termId: "other", term: { status: "active", ancestorIds: [] } },
    ],
    topicDocument: { topicId: "topic" },
  };
  assert.deepEqual(watchTargets(d, "match", { addedTermIds: ["child"] }), [
    { targetType: "document", targetId: "d" },
    { targetType: "term", targetId: { in: ["child", "parent"] } },
  ]);
  assert.deepEqual(watchTargets(d, "match", { addedTermIds: [] }), [
    { targetType: "document", targetId: "d" },
  ]);
  assert.deepEqual(
    addedAcceptedTermIds(["child"], [{ termId: "child", status: "accepted" }]),
    [],
  );
  assert.deepEqual(
    addedAcceptedTermIds(
      ["child", "new"],
      [{ termId: "child", status: "accepted" }],
    ),
    ["new"],
  );
  assert.equal(isEventActor({ userId: "owner" }, d, undefined), true);
  assert.equal(isEventActor({ userId: "other" }, d, undefined), false);
});
test("scan rejects absent distances and respects seen time and cached IDs", () => {
  for (const value of [null, undefined, "", false, NaN, Infinity, -1, 0.61])
    assert.equal(validMatchDistance(value), false);
  assert.equal(validMatchDistance(0.6), true);
  assert.equal(
    scanSince({
      createdAt: new Date(0),
      lastRunAt: new Date(100),
      lastSeenAt: new Date(200),
    }).getTime(),
    200,
  );
  assert.deepEqual(
    newMatchIds({ newDocumentIds: ["a"] }, [
      { id: "a" },
      { id: "b" },
      { id: "b" },
    ]),
    ["b"],
  );
});
test("saved search destination opens repository with search and facets", () => {
  const url = new URL(
    searchUrl("org", "maintenance", { facets: { category: ["term"] } }),
    "https://example.test",
  );
  assert.equal(url.pathname, "/org/org/repository");
  assert.equal(url.searchParams.get("search"), "maintenance");
  assert.equal(url.searchParams.get("facet"), "category:term");
});
