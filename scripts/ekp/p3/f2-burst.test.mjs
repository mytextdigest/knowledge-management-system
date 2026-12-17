import test from "node:test";
import assert from "node:assert/strict";
import { aggregateMatch } from "../../../src/lib/watch/aggregate.js";
test("burst counts distinct documents and resets after an hour", async () => {
  const w = {
    id: "w",
    orgId: "o",
    userId: "u",
    lastNotifiedAt: null,
    burstDocumentIds: [],
    burstNotificationId: null,
  };
  const notices = [];
  let queue = Promise.resolve();
  const tx = {
    $queryRaw: async () => [],
    watch: {
      findUnique: async () => ({ ...w }),
      update: async ({ data }) => Object.assign(w, data),
    },
    notificationPreference: { findUnique: async () => null },
    notification: {
      create: async ({ data }) => {
        const n = { ...data, id: String(notices.length) };
        notices.push(n);
        return n;
      },
      updateMany: async ({ where, data }) =>
        Object.assign(
          notices.find((n) => n.id === where.id),
          data,
        ),
    },
  };
  const db = {
    $transaction: (fn) => {
      const result = queue.then(() => fn(tx));
      queue = result.catch(() => {});
      return result;
    },
  };
  const now = new Date("2026-12-15T12:00:00Z");
  assert.deepEqual(
    await Promise.all(
      ["a", "a", "b"].map((id) => aggregateMatch(db, w, id, "/hub", now)),
    ),
    [true, false, false],
  );
  assert.equal(notices.length, 1);
  assert.equal(notices[0].body, "2 new documents match your watchlist.");
  assert.equal(
    await aggregateMatch(db, w, "a", "/hub", new Date(now.getTime() + 3600000)),
    true,
  );
  assert.equal(notices.length, 2);
});

// A direct follow must retain the second change rather than discard it.
test("direct changes aggregate into one hourly notification", async () => {
  const { aggregateChange } = await import(
    "../../../src/lib/watch/aggregate.js"
  );
  const w = {
    id: "w",
    orgId: "o",
    userId: "u",
    lastNotifiedAt: null,
    burstDocumentIds: [],
    burstNotificationId: null,
  };
  const notices = [];
  const tx = {
    $queryRaw: async () => [],
    watch: {
      findUnique: async () => ({ ...w }),
      update: async ({ data }) => Object.assign(w, data),
    },
    notificationPreference: { findUnique: async () => null },
    notification: {
      create: async ({ data }) => {
        const n = { ...data, id: "n" };
        notices.push(n);
        return n;
      },
      updateMany: async ({ data }) => Object.assign(notices[0], data),
    },
  };
  const db = { $transaction: (fn) => fn(tx) };
  const now = new Date("2026-12-17T12:00:00Z");
  assert.equal(
    await aggregateChange(db, w, "replaced", "/document?id=a", now),
    true,
  );
  assert.equal(
    await aggregateChange(db, w, "restored", "/document?id=a", now),
    false,
  );
  assert.equal(notices.length, 1);
  assert.equal(notices[0].body, "2 changes: replaced, restored.");
});
