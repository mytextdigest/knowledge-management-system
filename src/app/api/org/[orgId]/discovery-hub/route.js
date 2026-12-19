import { nearbyTopics } from "@/lib/discovery/nearby.mjs";
import { prisma } from "@/lib/prisma";
import { context, reply } from "@/lib/discovery/access";
import { orgSearch } from "@/lib/vectorSearch";
import { recipientWhere } from "@/lib/watch/events";
export async function GET(req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const p = new URL(req.url).searchParams,
    type = p.get("type"),
    id = p.get("id");
  if (!id || !["term", "topic"].includes(type))
    return reply({ error: "Invalid hub" }, 400);
  const term = type === "term";
  const hub = term
    ? await prisma.term.findFirst({
        where: { id, status: "active", termSet: { orgId: c.orgId } },
        include: { synonyms: true },
      })
    : await prisma.topic.findFirst({
        where: { id, orgId: c.orgId, scope: "repository" },
        select: { id: true, name: true, centroidEmbedding: true },
      });
  if (!hub) return reply({ error: "Not found" }, 404);
  const access = await recipientWhere(prisma, c.orgId, c.userId);
  if (!access) return reply({ error: "Forbidden" }, 403);
  const where = {
    AND: [
      access,
      term
        ? {
            terms: {
              some: {
                status: "accepted",
                term: {
                  status: "active",
                  OR: [{ id }, { ancestorIds: { has: id } }],
                },
              },
            },
          }
        : { topicDocument: { topicId: id } },
    ],
  };
  const [count, popular, recent] = await Promise.all([
    prisma.document.count({ where }),
    prisma.document.findMany({
      where,
      orderBy: [{ interactions: { _count: "desc" } }, { createdAt: "desc" }],
      take: 20,
      select: { id: true, filename: true },
    }),
    prisma.document.findMany({
      where: {
        AND: [
          where,
          {
            OR: [
              { createdAt: { gte: new Date(Date.now() - 30 * 86400000) } },
              {
                contentUpdatedAt: { gte: new Date(Date.now() - 30 * 86400000) },
              },
            ],
          },
        ],
      },
      take: 20,
      orderBy: [
        { contentUpdatedAt: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
      ],
      select: { id: true, filename: true },
    }),
  ]);
  let docs = popular;
  try {
    if (!term && Array.isArray(hub.centroidEmbedding) && count) {
      const eligible = await prisma.document.findMany({
        where,
        select: { id: true, filename: true },
      });
      const member = await prisma.organizationMember.findUnique({
        where: { orgId_userId: { orgId: c.orgId, userId: c.userId } },
      });
      const embedding = hub.centroidEmbedding;
      const rows = await orgSearch(embedding, {
        orgId: c.orgId,
        userId: c.userId,
        isSuperAdmin: member?.role === "super_admin",
        limit: 200,
        eligibleDocumentIds: eligible.map((d) => d.id),
      });
      const byId = new Map(eligible.map((d) => [d.id, d]));
      docs = [
        ...new Set([
          ...rows.map((r) => r.document_id),
          ...popular.map((d) => d.id),
        ]),
      ]
        .map((id) => byId.get(id))
        .filter(Boolean)
        .slice(0, 20);
    }
  } catch (error) {
    console.warn("Hub relevance unavailable:", error.message);
  }
  const termSelect = { id: true, label: true };
  const visibleTerm = { status: "active", termSet: { orgId: c.orgId } };
  const [breadcrumbs, related] = term
    ? await Promise.all([
        prisma.term.findMany({
          where: { ...visibleTerm, id: { in: hub.ancestorIds } },
          select: termSelect,
        }),
        prisma.term.findMany({
          where: {
            ...visibleTerm,
            OR: [
              { parentId: id },
              { id: hub.parentId || id },
              { relationsFrom: { some: { toTermId: id } } },
              { relationsTo: { some: { fromTermId: id } } },
            ],
            NOT: { id },
          },
          select: termSelect,
          take: 30,
        }),
      ])
    : [[], []];
  breadcrumbs.sort(
    (a, b) => hub.ancestorIds.indexOf(a.id) - hub.ancestorIds.indexOf(b.id),
  );
  const [decisions, lessons, topicRows] = await Promise.all([
    prisma.decision.findMany({
      where: { document: where, status: "active" },
      select: { id: true, statement: true, documentId: true },
      take: 10,
      orderBy: { createdAt: "desc" },
    }),
    prisma.lesson.findMany({
      where: { orgId: c.orgId, status: "published", document: where },
      select: { id: true, whatHappened: true, documentId: true },
      take: 10,
      orderBy: { createdAt: "desc" },
    }),
    prisma.topicDocument.findMany({
      where: { document: where, topic: { orgId: c.orgId, scope: "repository" } },
      select: { topicId: true },
      distinct: ["topicId"],
    }),
  ]);
  const topicIds = topicRows.map((t) => t.topicId);
  // Only expose expertise for topics whose entire published corpus is visible.
  const safeTopics = await prisma.topic.findMany({
    where: {
      id: { in: topicIds },
      orgId: c.orgId,
      topicDocuments: { none: { document: { NOT: access } } },
    },
    select: { id: true },
  });
  const expertRows = await prisma.topicExpertise.findMany({
    where: {
      topicId: { in: safeTopics.map((t) => t.id) },
      user: { orgMembers: { some: { orgId: c.orgId } } },
    },
    orderBy: { score: "desc" },
    take: 50,
    select: { topicId: true, userId: true, user: { select: { name: true } } },
  });
  // A term hub spans several topics: list each person once, at their best score.
  const seenExperts = new Set();
  const experts = expertRows
    .filter((e) => !seenExperts.has(e.userId) && seenExperts.add(e.userId))
    .slice(0, 10);
  const nearby = term ? [] : await nearbyTopics(prisma, c.orgId, id, access);
  return reply({
    nearby,
    decisions,
    lessons,
    experts,
    breadcrumbs,
    related,
    name: hub.label || hub.name,
    synonyms: hub.synonyms?.map((s) => s.label) || [],
    count,
    docs,
    recent,
  });
}
