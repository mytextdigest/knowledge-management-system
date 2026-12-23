// Department admins may review duplicate flags in the departments they run.
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/alpha-bugfix/duplicate-review-permission.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canManageDocument } from "../../src/lib/access/documentAccess.js";

const route = readFileSync(new URL("../../src/app/api/documents/[id]/duplicates/[duplicateId]/route.js", import.meta.url), "utf8");
const select = Function(`return ${route.match(/document\.findUnique\(\{[\s\S]*?select: (\{.*\}),\n/)[1]}`)();

// What the endpoint loads for a KMS upload in department d1, and only that.
const stored = { id: "doc", userId: "author", orgId: "o", departmentId: "d1", project: null };
const loaded = Object.fromEntries(Object.keys(select).map((key) => [key, stored[key]]));

const db = {
  departmentMember: {
    findUnique: async ({ where: { departmentId_userId: w } }) => (w.departmentId === "d1" && w.userId === "admin" ? { role: "admin" } : null),
  },
};
const can = (userId, role) => canManageDocument({ ...loaded, aclSyncedAt: null }, { userId, role, db });

test("the duplicate endpoint loads what the permission rule needs", async () => {
  assert.equal(await can("admin", "dept_admin"), true, "admin of the document's department");
  assert.equal(await can("other", "dept_admin"), false, "admin of another department");
  assert.equal(await can("other", "employee"), false);
  assert.equal(await can("author", "employee"), true);
  assert.equal(await can("other", "super_admin"), true);
});
