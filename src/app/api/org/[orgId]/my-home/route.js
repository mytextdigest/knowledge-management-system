import { prisma } from "@/lib/prisma";
import { context, scope, reply } from "@/lib/discovery/access";
import { recipientWhere } from "@/lib/watch/events";

// Read persisted matches without embedding queries on the request path.
export async function GET(req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const access = await recipientWhere(prisma, c.orgId, c.userId);
  if (!access) return reply({ error: "Forbidden" }, 403);
  const where = {
    ...scope(c),
    type: {
      in: [
        "watch.document_changed",
        "watch.new_match",
        "saved_search.new_results",
      ],
    },
  };
  const searches = await prisma.savedSearch.findMany({
    where: scope(c),
    select: { id: true, name: true, newDocumentIds: true },
  });
  const ids = [...new Set(searches.flatMap((s) => s.newDocumentIds))];
  // Recheck access in one bounded-by-cached-IDs query to avoid leaking revoked matches.
  const readable = new Set(
    ids.length
      ? (
          await prisma.document.findMany({
            where: { AND: [access, { id: { in: ids } }] },
            select: { id: true },
          })
        ).map((d) => d.id)
      : [],
  );
  const saved = searches.map((s) => ({
    id: s.id,
    name: s.name,
    newCount: s.newDocumentIds.filter((id) => readable.has(id)).length,
  }));
  if (new URL(req.url).searchParams.get("summary") === "1") {
    return reply({
      updates: await prisma.notification.count({
        where: { ...where, readAt: null },
      }),
      newMatches: saved.reduce((n, s) => n + s.newCount, 0),
    });
  }
  const [views, updates] = await Promise.all([
    prisma.documentInteraction.findMany({
      where: { ...scope(c), type: "view", document: access },
      orderBy: { createdAt: "desc" },
      distinct: ["documentId"],
      take: 10,
      select: { document: { select: { id: true, filename: true } } },
    }),
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        body: true,
        link: true,
        readAt: true,
        createdAt: true,
      },
    }),
  ]);
  return reply({ recent: views.map((v) => v.document), saved, updates });
}
