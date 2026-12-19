import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import * as filters from "../../../src/lib/discovery/filters.mjs";
const root = new URL("../../../", import.meta.url);
async function setup(
  kind,
  c = { orgId: "o", userId: "u", role: "member" },
  allowed = true,
) {
  const calls = [];
  const rows = [
    {
      id: "s",
      orgId: "o",
      userId: "u",
      name: "mine",
      query: "maintenance",
      filters: { facets: {} },
    },
    { id: "foreign", orgId: "o", userId: "v", name: "other" },
    { id: "elsewhere", orgId: "p", userId: "u", name: "elsewhere" },
  ];
  const watches = [
    { id: "w", orgId: "o", userId: "u", targetType: "document", targetId: "d" },
  ];
  const match = (r, w) => Object.entries(w).every(([k, v]) => r[k] === v);
  const table = (name, items) =>
    Object.fromEntries(
      [
        "findFirst",
        "findMany",
        "create",
        "update",
        "updateMany",
        "deleteMany",
      ].map((method) => [
        method,
        async (a) => {
          calls.push({ name, method, ...a });
          const found = items.filter((r) => match(r, a.where || {}));
          if (method === "findFirst") return found[0] || null;
          if (method === "findMany") return found;
          if (method === "create") return { ...a.data, id: "new" };
          if (method === "update") return { ...found[0], ...a.data };
          return { count: found.length };
        },
      ]),
    );
  const prisma = {
    savedSearch: table("savedSearch", rows),
    watch: table("watch", watches),
    $transaction: async (a) => Promise.all(a),
  };
  const reply = (data, status = 200) => ({ data, status });
  const adapters = {
    "@/lib/prisma": { prisma },
    "@/lib/discovery/access": {
      context: async () => c,
      scope: (x) => ({ orgId: x.orgId, userId: x.userId }),
      reply,
      target: async () => (allowed ? { label: "Readable" } : null),
    },
    "@/lib/discovery/filters.mjs": filters,
  };
  const ctx = vm.createContext({ URL, URLSearchParams, encodeURIComponent });
  const source = await readFile(
    new URL(`src/app/api/org/[orgId]/${kind}/route.js`, root),
    "utf8",
  );
  const mod = new vm.SourceTextModule(source, { context: ctx });
  await mod.link(async (key) => {
    const a = adapters[key];
    assert.ok(a, key);
    return new vm.SyntheticModule(
      Object.keys(a),
      function () {
        for (const k of Object.keys(a)) this.setExport(k, a[k]);
      },
      { context: ctx },
    );
  });
  await mod.evaluate();
  return {
    calls,
    run: (method, query = "", body) =>
      mod.namespace[method](
        { url: "http://localhost/" + query, json: async () => body },
        { params: Promise.resolve({ orgId: "o" }) },
      ),
  };
}
test("saved search list and run are owner and organization scoped", async () => {
  const x = await setup("saved-searches");
  assert.equal((await x.run("GET")).data.length, 1);
  assert.equal((await x.run("GET", "?run=foreign")).status, 404);
  assert.equal((await x.run("GET", "?run=elsewhere")).status, 404);
  assert.match((await x.run("GET", "?run=s")).data.url, /search=maintenance/);
});
test("duplicate replacement requires consent and cannot cross organizations", async () => {
  const x = await setup("saved-searches");
  const b = { name: "mine", query: "x", filters: {} };
  assert.equal((await x.run("POST", "", b)).status, 409);
  assert.equal((await x.run("POST", "", { ...b, replace: true })).status, 200);
  assert.equal(
    (await x.run("POST", "", { ...b, name: "elsewhere", replace: true }))
      .status,
    201,
  );
});
test("guest can enable in-app notifications on create or patch", async () => {
  const x = await setup("saved-searches", {
    orgId: "o",
    userId: "u",
    role: "guest",
  });
  assert.equal(
    (
      await x.run("POST", "", {
        name: "new",
        query: "x",
        filters: {},
        notify: true,
      })
    ).data.notify,
    true,
  );
  await x.run("PATCH", "", { id: "s", notify: true });
  assert.equal(x.calls.at(-1).data.notify, true);
});
test("foreign rename rejected and delete predicates scoped", async () => {
  const x = await setup("saved-searches");
  assert.equal(
    (await x.run("PATCH", "", { id: "foreign", name: "x" })).status,
    404,
  );
  await x.run("DELETE", "?id=foreign");
  for (const call of x.calls.filter((c) => c.method === "deleteMany")) {
    assert.equal(call.where.userId, "u");
    assert.equal(call.where.orgId, "o");
  }
});
test("watch denies unreadable target and masks revoked access", async () => {
  const x = await setup("watches", undefined, false);
  assert.equal(
    (await x.run("POST", "", { targetType: "document", targetId: "d" })).status,
    404,
  );
  const r = (await x.run("GET")).data[0];
  assert.equal(r.unavailable, true);
  assert.equal(r.targetId, undefined);
  assert.equal(r.href, undefined);
});
test("watch supports four types and scopes unfollow", async () => {
  const x = await setup("watches");
  for (const targetType of ["document", "topic", "term", "saved_search"])
    assert.equal(
      (await x.run("POST", "", { targetType, targetId: "d" })).status,
      200,
    );
  assert.equal(
    (await x.run("POST", "", { targetType: "person", targetId: "d" })).status,
    400,
  );
  await x.run("DELETE", "?id=w");
  assert.equal(x.calls.at(-1).where.userId, "u");
  assert.equal(x.calls.at(-1).where.orgId, "o");
});
test("both routes propagate authentication denial before querying", async () => {
  for (const kind of ["saved-searches", "watches"]) {
    const x = await setup(kind, { error: { status: 401 } });
    for (const method of ["GET", "POST", "DELETE"])
      assert.equal((await x.run(method)).status, 401);
    assert.equal(x.calls.length, 0);
  }
});
