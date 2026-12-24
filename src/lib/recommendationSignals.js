import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { knowledgeAccessSql, searchAccessSql } from "@/lib/access/documentAccess";
import { conflictReason, latestVotes, VOTES } from "@/lib/recommendationFeed.mjs";

// Reasons to recommend a document that need no AI: what changed, conflicts,
// saved searches and what colleagues open. Every query only returns documents
// the person may open.

const PER_REASON = 6;
const MIN_TRENDING_PEOPLE = 2; // one reader isn't a trend, and would be identifiable
const OPENED = Prisma.sql`('view', 'download')`;
const day = (value) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** documentId → "up" | "down", from the thumbs on the Recommendations page. */
export async function recommendationVotes({ orgId, userId, db = prisma }) {
  return latestVotes(await db.documentInteraction.findMany({
    where: { orgId, userId, type: { in: Object.values(VOTES) } },
    orderBy: { createdAt: "desc" },
    select: { documentId: true, type: true },
  }));
}

/** Replaces the person's vote on a document; `vote` null removes it. */
export async function saveRecommendationVote({ orgId, userId, documentId, vote, db = prisma }) {
  const remove = db.documentInteraction.deleteMany({ where: { orgId, userId, documentId, type: { in: Object.values(VOTES) } } });
  await db.$transaction(vote ? [remove, db.documentInteraction.create({ data: { orgId, userId, documentId, type: VOTES[vote] } })] : [remove]);
}

const inOrg = (orgId, alias) => {
  const t = Prisma.raw(alias);
  return Prisma.sql`(${t}."orgId" = ${orgId} OR ${t}."projectId" IS NOT NULL) AND ${t}."supersededById" IS NULL`;
};

/** Whether a document could be recommended to this person (their own unpublished files can be). */
export async function canRecommendDocument({ orgId, userId, isSuperAdmin, documentId, db = prisma }) {
  const rows = await db.$queryRaw`
    SELECT 1 FROM "Document" d LEFT JOIN "Project" p ON p.id = d."projectId"
    WHERE d.id = ${documentId} AND COALESCE(d."orgId", p."orgId") = ${orgId}
      AND ${knowledgeAccessSql({ userId, isSuperAdmin })}`;
  return rows.length > 0;
}

export async function signalRecommendations({ orgId, userId, isSuperAdmin = false, db = prisma }) {
  const access = searchAccessSql({ userId, orgId, isSuperAdmin });
  const visible = Prisma.sql`${inOrg(orgId, "d")} AND ${access}`;
  const opened = Prisma.sql`(
    SELECT "documentId", MAX(created_at) AS at FROM "DocumentInteraction"
    WHERE "orgId" = ${orgId} AND "userId" = ${userId} AND type IN ${OPENED}
    GROUP BY "documentId"
  )`;

  const [conflicts, updated, searches, trending, [week]] = await Promise.all([
    // Once per conflict: from the document opened last to the other one.
    db.$queryRaw`
      SELECT * FROM (
        SELECT DISTINCT ON (c.id) d.id, c.summary, mine.filename AS "openedFilename", o.at
        FROM "DocumentConflict" c
        JOIN ${opened} o ON o."documentId" IN (c."documentAId", c."documentBId")
        JOIN "Document" mine ON mine.id = o."documentId"
        JOIN "Document" d ON d.id = CASE WHEN c."documentAId" = mine.id THEN c."documentBId" ELSE c."documentAId" END
        WHERE c.status = 'flagged' AND ${visible}
          AND ${inOrg(orgId, "mine")} AND ${searchAccessSql({ userId, orgId, isSuperAdmin, alias: "mine" })}
        ORDER BY c.id, o.at DESC
      ) x ORDER BY at DESC LIMIT ${PER_REASON}`,
    db.$queryRaw`
      SELECT d.id, d.content_updated_at AS "updatedAt"
      FROM ${opened} o JOIN "Document" d ON d.id = o."documentId"
      WHERE d.content_updated_at > o.at AND ${visible}
      ORDER BY d.content_updated_at DESC LIMIT ${PER_REASON}`,
    db.savedSearch.findMany({ where: { orgId, userId, newDocumentIds: { isEmpty: false } }, orderBy: { lastRunAt: "desc" }, select: { name: true, newDocumentIds: true } }),
    db.$queryRaw`
      SELECT d.id, dept.name AS department, COUNT(DISTINCT di."userId")::int AS people, COUNT(*)::int AS views
      FROM "DocumentInteraction" di
      JOIN "Document" d ON d.id = di."documentId"
      LEFT JOIN "Project" p ON p.id = d."projectId"
      JOIN "Department" dept ON dept.id = COALESCE(d."departmentId", p."departmentId")
      WHERE di."orgId" = ${orgId} AND di.type IN ${OPENED} AND di.created_at > NOW() - INTERVAL '7 days'
        AND (${isSuperAdmin} OR EXISTS (SELECT 1 FROM "DepartmentMember" dm WHERE dm."departmentId" = dept.id AND dm."userId" = ${userId}))
        AND NOT EXISTS (
          SELECT 1 FROM "DocumentInteraction" own WHERE own."documentId" = d.id AND own."userId" = ${userId}
            AND own.type IN ${OPENED} AND own.created_at > NOW() - INTERVAL '30 days')
        AND ${visible}
      GROUP BY d.id, dept.name
      HAVING COUNT(DISTINCT di."userId") >= ${MIN_TRENDING_PEOPLE}
      ORDER BY people DESC, views DESC LIMIT ${PER_REASON}`,
    db.$queryRaw`SELECT COUNT(DISTINCT "documentId")::int AS n FROM "DocumentInteraction"
      WHERE "orgId" = ${orgId} AND "userId" = ${userId} AND type IN ${OPENED} AND created_at > NOW() - INTERVAL '7 days'`,
  ]);

  const matchIds = [...new Set(searches.flatMap((s) => s.newDocumentIds.slice(-PER_REASON)))];
  const openable = new Set(matchIds.length
    ? (await db.$queryRaw`SELECT d.id FROM "Document" d WHERE d.id IN (${Prisma.join(matchIds)}) AND ${visible}`).map((r) => r.id)
    : []);
  const saved = searches.flatMap((s) => s.newDocumentIds.slice(-PER_REASON).filter((id) => openable.has(id))
    .map((documentId) => ({ documentId, kind: "saved", search: s.name, reason: `New match for your saved search “${s.name}”.` })));

  return {
    conflict: conflicts.map((r) => ({ documentId: r.id, kind: "conflict", reason: conflictReason(r.summary, r.openedFilename) })),
    updated: updated.map((r) => ({ documentId: r.id, kind: "updated", reason: `Updated on ${day(r.updatedAt)}, after you last opened it.` })),
    saved,
    trending: trending.map((r) => ({ documentId: r.id, kind: "trending", reason: `One of the most opened documents in ${r.department} this week (${r.views} views).` })),
    viewedThisWeek: week.n,
  };
}

/** Adds what a card shows about the document itself. Access was checked before. */
export async function describeDocuments(items, { db = prisma } = {}) {
  if (!items.length) return [];
  const department = { select: { id: true, name: true } };
  const documents = new Map((await db.document.findMany({
    where: { id: { in: items.map((i) => i.documentId) } },
    select: { id: true, filename: true, contentType: true, department, project: { select: { name: true, department } } },
  })).map((d) => [d.id, d]));
  return items.filter((i) => documents.has(i.documentId)).map((item) => {
    const d = documents.get(item.documentId);
    const owner = d.department || d.project?.department || null;
    return { ...item, filename: d.filename || "Untitled document", contentType: d.contentType, departmentId: owner?.id || null, departmentName: owner?.name || null };
  });
}
