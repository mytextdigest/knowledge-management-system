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
      updateMany: async ({ where, data }) => {
        const n = notices.find((x) => x.id === where.id);
        if (n) Object.assign(n, data);
        return { count: n ? 1 : 0 };
      },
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
      updateMany: async ({ data }) => {
        Object.assign(notices[0], data);
        return { count: 1 };
      },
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

test("grouped change re-surfaces a read notice and names each kind once", async () => {
  const { aggregateChange } = await import(
    "../../../src/lib/watch/aggregate.js"
  );
  const now = new Date("2026-12-17T12:00:00Z");
  const w = {
    id: "w",
    orgId: "o",
    userId: "u",
    lastNotifiedAt: new Date(now.getTime() - 600000),
    burstDocumentIds: ["replaced"],
    burstNotificationId: "n",
  };
  const notices = [
    { id: "n", body: "1 changes: replaced.", readAt: new Date(0), createdAt: new Date(0) },
  ];
  const tx = {
    $queryRaw: async () => [],
    watch: { findUnique: async () => w, update: async () => w },
    notificationPreference: { findUnique: async () => null },
    notification: {
      create: async ({ data }) => {
        const n = { ...data, id: "new" };
        notices.push(n);
        return n;
      },
      updateMany: async ({ where, data }) => {
        const n = notices.find((x) => x.id === where.id);
        if (n) Object.assign(n, data);
        return { count: n ? 1 : 0 };
      },
    },
  };
  const db = { $transaction: (fn) => fn(tx) };
  assert.equal(await aggregateChange(db, w, "replaced", "/document?id=a", now), false);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].body, "2 changes: replaced.");
  assert.equal(notices[0].readAt, null);
  assert.equal(notices[0].createdAt, now);
  // The grouped notice was removed: a new one is created instead of losing the update.
  notices.length = 0;
  w.burstDocumentIds = ["replaced"];
  await aggregateChange(db, w, "restored", "/document?id=a", now);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].id, "new");
});
