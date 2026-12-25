import { prisma } from "@/lib/prisma";
import { isSuperAdmin } from "@/lib/orgGuard";
import { confirmationFor, groupExperts } from "./people.mjs";

/**
 * Whom a department admin may confirm, and for which topics: the topic is in a
 * department they administer and the person belongs to it. Same rule as
 * PATCH /context/experts/[topicId], which has the final say.
 */
async function departmentAdminRights(db, { orgId, viewerUserId, rows }) {
  const administered = (await db.departmentMember.findMany({
    where: { userId: viewerUserId, role: "admin", department: { orgId } },
    select: { departmentId: true },
  })).map((m) => m.departmentId);
  if (!administered.length) return () => false;
  const [topics, memberships] = await Promise.all([
    db.topic.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.topicId))] } },
      select: { id: true, project: { select: { departmentId: true } }, topicDocuments: { select: { document: { select: { departmentId: true } } } } },
    }),
    db.departmentMember.findMany({
      where: { departmentId: { in: administered }, userId: { in: [...new Set(rows.map((r) => r.id))] } },
      select: { userId: true, departmentId: true },
    }),
  ]);
  const topicDepartments = new Map(topics.map((t) => [t.id, new Set([t.project?.departmentId, ...t.topicDocuments.map((x) => x.document.departmentId)])]));
  return (row) => memberships.some((m) => m.userId === row.id && topicDepartments.get(row.topicId)?.has(m.departmentId));
}

/** The Experts page: people with their topics, role, departments and what the viewer may do. */
export async function expertDirectory({ orgId, viewerUserId, role, rows, db = prisma }) {
  if (!rows.length) return [];
  const superAdmin = isSuperAdmin(role);
  const ids = [...new Set(rows.map((r) => r.id))];
  const [mayConfirm, members, memberships] = await Promise.all([
    superAdmin ? () => true : role === "dept_admin" ? departmentAdminRights(db, { orgId, viewerUserId, rows }) : () => false,
    db.organizationMember.findMany({ where: { orgId, userId: { in: ids } }, select: { userId: true, role: true } }),
    db.departmentMember.findMany({
      // Everyone but super admins sees only the departments they share with the person.
      where: { userId: { in: ids }, department: { orgId, ...(superAdmin ? {} : { members: { some: { userId: viewerUserId } } }) } },
      select: { userId: true, department: { select: { name: true } } },
      orderBy: { department: { name: "asc" } },
    }),
  ]);
  const people = groupExperts(rows.map((row) => ({
    ...row,
    confirmAs: confirmationFor(row, { viewerUserId, mayConfirm: mayConfirm(row) }),
    canDismiss: row.id === viewerUserId,
  })));
  return people.map((person) => ({
    ...person,
    role: members.find((m) => m.userId === person.id)?.role || null,
    departments: memberships.filter((m) => m.userId === person.id).map((m) => m.department.name),
  }));
}
