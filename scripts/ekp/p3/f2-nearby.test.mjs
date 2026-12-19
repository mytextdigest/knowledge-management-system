import { test } from "node:test";
import assert from "node:assert/strict";
import { nearbyTopics } from "../../../src/lib/discovery/nearby.mjs";
const access = { AND: [{ orgId: "o" }, { lifecycle: "published" }] };
test("nearby uses complete readable corpus and returns only ranked names and ids", async () => {
  const db = {
    topic: {
      findMany: async (q) => {
        assert.deepEqual(q.where, {
          orgId: "o",
          scope: "repository",
          topicDocuments: {
            some: { document: access },
            none: { document: { NOT: access } },
          },
        });
        return [
          { id: "a", centroidEmbedding: [1, 0] },
          { id: "b", name: "Near", centroidEmbedding: [1, 1] },
          { id: "c", name: "Far", centroidEmbedding: [0, 1] },
          { id: "d", centroidEmbedding: [1] },
        ];
      },
    },
  };
  assert.deepEqual(await nearbyTopics(db, "o", "a", access), [
    { id: "b", name: "Near" },
  ]);
});
test("unreadable or missing source yields no recommendations", async () => {
  assert.deepEqual(
    await nearbyTopics(
      {
        topic: {
          findMany: async () => [{ id: "b", centroidEmbedding: [1, 0] }],
        },
      },
      "o",
      "a",
      access,
    ),
    [],
  );
});
