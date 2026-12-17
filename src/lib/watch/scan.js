import { recipientWhere } from "./events.js";
import { validMatchDistance, scanSince, newMatchIds } from "./policy.mjs";
import { searchUrl, resolveFacets } from "../discovery/filters.mjs";
import { facetSelection } from "../taxonomy/facets.mjs";
import { notify } from "../notifications/notify.js";
import OpenAI from "openai";
import { orgSearch } from "../vectorSearch.js";
import { resolveOpenAIKey } from "../../utils/key_helper.js";
import { corpusFilters } from "../search/corpusFilters.mjs";
// Same vector retrieval, embedding model and limit as the repository F7 branch.
// Filter the publication window before embedding to avoid unnecessary API calls.
export async function matchingDocuments(db, s, since, until = new Date()) {
  const access = await recipientWhere(db, s.orgId, s.userId);
  if (!access) return [];
  const { filters: f } = await resolveFacets(db, s.orgId, s.filters);
  const { filters } = await facetSelection(
    db,
    s.orgId,
    Object.fromEntries(Object.entries(f.facets).map(([k, v]) => [k, v[0]])),
  );
  const publications = await db.auditLog.findMany({
    where: {
      orgId: s.orgId,
      action: "document.published",
      entityType: "document",
      createdAt: { gt: since, lte: until },
      NOT: { actorUserId: s.userId },
    },
    select: { entityId: true },
  });
  const and = [access, ...filters, ...corpusFilters(f)];
  if (f.departmentId)
    and.push({
      OR: [
        { departmentId: f.departmentId },
        { project: { departmentId: f.departmentId } },
      ],
    });
  const window = {
    OR: [
      { createdAt: { gt: since, lte: until }, userId: { not: s.userId } },
      { id: { in: publications.map((p) => p.entityId).filter(Boolean) } },
    ],
  };
  const query = s.query.trim();
  if (query) {
    const eligible = await db.document.findMany({
      where: { AND: [...and, window] },
      select: { id: true },
    });
    if (!eligible.length) return [];
    const key = await resolveOpenAIKey({ orgId: s.orgId, userId: s.userId });
    if (key) {
      const member = await db.organizationMember.findUnique({
        where: { orgId_userId: { orgId: s.orgId, userId: s.userId } },
      });
      if (!member) return [];
      const openai = new OpenAI({ apiKey: key });
      const embedding = (
        await openai.embeddings.create({
          model: "text-embedding-3-small",
          input: query,
        })
      ).data[0].embedding;
      const rows = await orgSearch(embedding, {
        orgId: s.orgId,
        userId: s.userId,
        isSuperAdmin: member.role === "super_admin",
        scope: f.departmentId ? "department" : "organization",
        departmentId: f.departmentId || null,
        limit: 200,
        eligibleDocumentIds: eligible.map((d) => d.id),
      });
      and.push({
        id: {
          in: [
            ...new Set(
              rows
                .filter((r) => validMatchDistance(r.distance))
                .map((r) => r.document_id),
            ),
          ],
        },
      });
    } else
      and.push({
        OR: ["filename", "content", "summary"].map((k) => ({
          [k]: { contains: query, mode: "insensitive" },
        })),
      });
  }
  return db.document.findMany({
    where: { AND: [...and, window] },
    select: { id: true },
  });
}
// Persist new matches for every search, independently of notification preferences.
export async function scanSavedSearches({ prisma: db, orgId }) {
  const now = new Date();
  let notified = 0;
  for (const s of await db.savedSearch.findMany({ where: { orgId } })) {
    try {
      const rows = await matchingDocuments(db, s, scanSince(s), now);
      const freshIds = newMatchIds(s, rows);
      const claim = await db.savedSearch.updateMany({
        where: {
          id: s.id,
          orgId,
          lastRunAt: s.lastRunAt,
          lastSeenAt: s.lastSeenAt,
        },
        data: {
          lastRunAt: now,
          newDocumentIds: [...new Set([...s.newDocumentIds, ...freshIds])],
        },
      });
      if (claim.count && freshIds.length && s.notify) {
        await notify({
          orgId,
          userIds: [s.userId],
          type: "saved_search.new_results",
          title: "New saved search results",
          body: `${freshIds.length} new documents match your saved search.`,
          link: searchUrl(
            orgId,
            s.query,
            (await resolveFacets(db, orgId, s.filters)).filters,
          ),
        });
        notified++;
      }
    } catch (error) {
      console.error("Saved search scan failed", s.id, error.message);
    }
  }
  return { notified };
}
