import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveOrgRole } from "@/lib/orgGuard";
import { canViewDocument } from "@/lib/access/documentAccess";
export const reply = (data, status = 200) =>
  NextResponse.json(data, {
    status,
  });
export async function context(params) {
  const { orgId } = await params;
  const session = await getServerSession();
  if (!session?.user?.email)
    return {
      error: reply(
        {
          error: "Unauthorized",
        },
        401,
      ),
    };
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role)
    return {
      error: reply(
        {
          error: "Forbidden",
        },
        403,
      ),
    };
  return {
    orgId,
    userId: user.id,
    role,
  };
}
export function scope(c) {
  return {
    orgId: c.orgId,
    userId: c.userId,
  };
}
const orgDocs = (c) => ({
  deletedAt: null,
  OR: [
    {
      scope: "repository",
      orgId: c.orgId,
    },
    {
      project: {
        scope: "org",
        orgId: c.orgId,
      },
    },
  ],
});
async function readable(doc, c) {
  return (
    doc &&
    (await canViewDocument(doc, {
      userId: c.userId,
      role: c.role,
    }))
  );
}
export async function target(c, type, id) {
  if (type === "saved_search") {
    const s = await prisma.savedSearch.findFirst({
      where: {
        ...scope(c),
        id,
      },
    });
    return s
      ? {
          label: s.name,
        }
      : null;
  }
  if (type === "document") {
    const d = await prisma.document.findFirst({
      where: {
        ...orgDocs(c),
        id,
      },
      include: {
        project: true,
      },
    });
    return (await readable(d, c))
      ? {
          label: d.filename || "Document",
          href: `/document?id=${encodeURIComponent(id)}`,
        }
      : null;
  }
  if (type === "topic" || type === "term") {
    const t =
      type === "topic"
        ? await prisma.topic.findFirst({
            where: {
              id,
              orgId: c.orgId,
              scope: "repository",
            },
          })
        : await prisma.term.findFirst({
            where: {
              id,
              status: "active",
              termSet: {
                orgId: c.orgId,
              },
            },
          });
    if (!t) return null;
    return {
      label: t.name || t.label,
      href: `/org/${encodeURIComponent(c.orgId)}/${type === "term" ? "terms" : "topics"}/${encodeURIComponent(id)}`,
    };
  }
  return null;
}
