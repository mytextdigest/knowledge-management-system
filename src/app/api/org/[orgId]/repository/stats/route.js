import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { isSuperAdmin, resolveOrgRole } from "@/lib/orgGuard";
import { repositoryAccessWhere, getUserPrincipals } from "@/lib/access/documentAccess";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// The repository page's four numbers, for super admins only, over every document the caller can
// browse there (same access rule as the listing; filters don't apply).
export async function GET(_req, { params }) {
  const session = await getServerSession();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !isSuperAdmin(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const memberships = await prisma.departmentMember.findMany({
    where: { userId: user.id },
    select: { departmentId: true, role: true },
  });
  const where = repositoryAccessWhere({
    orgId, role, userId: user.id,
    userDeptIds: memberships.map((m) => m.departmentId),
    adminDeptIds: memberships.filter((m) => m.role === "admin").map((m) => m.departmentId),
    principals: await getUserPrincipals(prisma, user.id, { orgId }),
  });
  const since = new Date(Date.now() - WEEK_MS);
  const classifiedWhere = { AND: [where, { classificationStatus: "published" }] };

  const [total, categories, classified, addedThisWeek] = await Promise.all([
    prisma.document.count({ where }),
    prisma.document.groupBy({ by: ["category"], where: { AND: [where, { category: { not: null } }] } }),
    prisma.document.aggregate({ where: classifiedWhere, _count: { _all: true }, _avg: { categoryConfidence: true } }),
    prisma.document.count({ where: { AND: [where, { createdAt: { gte: since } }] } }),
  ]);

  return NextResponse.json({
    total,
    categories: categories.length,
    classified: classified._count._all,
    averageConfidence: classified._avg.categoryConfidence,
    pendingReview: total - classified._count._all,
    addedThisWeek,
    since: since.toISOString(),
  });
}
