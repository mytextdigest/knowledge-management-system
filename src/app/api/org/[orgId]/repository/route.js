import { NextResponse } from "next/server";
import { thumbnailUrl } from "@/lib/thumbnails";
import { getServerSession } from "next-auth";
import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { search } from "@/lib/search/searchService";
import { repositoryAccessWhere, getUserPrincipals } from "@/lib/access/documentAccess";
import { resolveOpenAIKey } from "@/utils/key_helper";
import { chunkLocation } from "@/lib/chunkLocation";
import { linkedRecordings } from "@/lib/recordingCitations";
import { timeOf } from "@/lib/transcripts";

import { facetSelection, countFacets } from "@/lib/taxonomy/facets.mjs";
import {
  categoryCounts, categoryWhere, documentPermissions, resolveSort, sortDocuments, sortOrderBy,
} from "@/lib/repository/listing.mjs";

const PAGE_SIZE = 20;

const FILE_TYPE_EXTS = {
  pdf: [".pdf"],
  spreadsheet: [".xlsx", ".xls", ".csv"],
  doc: [".docx", ".doc"],
  text: [".txt", ".md"],
  slides: [".pptx"],
  recording: [".mp4", ".mov", ".mp3", ".m4a", ".wav"],
  image: [".png", ".jpg", ".jpeg"], // E11.2
};

export async function GET(req, { params }) {
  const session = await getServerSession();
  if (!session?.user?.email)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!role) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const deptFilter =
  searchParams.get("departmentId") ||
  searchParams.get("dept") ||
  null;
  const category    = searchParams.get("category")  || null;
  const lifecycle   = searchParams.get("lifecycle") || null;
  const fileType    = searchParams.get("fileType")  || null;
  const dateFrom    = searchParams.get("dateFrom")  || null;
  const dateTo      = searchParams.get("dateTo")    || null;
  const searchTerm = searchParams.get("search") || null;
  const documentId = searchParams.get("documentId") || null; // one document, in the listing's shape
  const page        = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

  // Resolve user's department memberships for RBAC
  const memberships = await prisma.departmentMember.findMany({
    where: { userId: user.id },
    select: { departmentId: true, role: true },
  });
  const userDeptIds = memberships.map((m) => m.departmentId);
  const adminDeptIds = memberships.filter((m) => m.role === "admin").map((m) => m.departmentId);

  // Repository documents plus documents of org-scope projects in the user's
  // departments (all for super_admin). Drafts only for super_admin and for a
  // dept_admin in the departments they administer (F1 browse policy).
  const principals = await getUserPrincipals(prisma, user.id, { orgId });
  const andConditions = [repositoryAccessWhere({ orgId, role, userId: user.id, userDeptIds, adminDeptIds, principals }), { deletedAt: null }];

  if (lifecycle === "suggested_review") {
    andConditions.push({ lifecycleSuggestion: { not: null } });
  } else if (lifecycle) {
    andConditions.push({ lifecycle });
  }

  // Kept by reference: the category chips count without this one condition.
  const categoryCondition = category ? categoryWhere(category) : null;
  if (categoryCondition) andConditions.push(categoryCondition);
  if (documentId) andConditions.push({ id: documentId });
  if (deptFilter) {
    // A document's department can come directly (repository-scoped docs) or
    // only via its project (project-scoped docs have Document.departmentId
    // = null; the department lives on Project.departmentId instead) — match
    // both, or every project-scoped document silently vanishes from this
    // department's listing. Same root cause/fix as scopeSql in vectorSearch.js.
    andConditions.push({
      OR: [
        { departmentId: deptFilter },
        { project: { departmentId: deptFilter } },
      ],
    });
  }

  if (dateFrom || dateTo) {
    const range = {};
    if (dateFrom) range.gte = new Date(dateFrom);
    if (dateTo) {
      // dateTo is a date-only string (e.g. "2026-06-29"); new Date() parses it
      // as UTC midnight, which would exclude same-day uploads made later that
      // day. Push the bound to the end of that calendar day instead.
      const end = new Date(dateTo);
      end.setUTCHours(23, 59, 59, 999);
      range.lte = end;
    }
    andConditions.push({ createdAt: range });
  }

  const extList = fileType && fileType !== "all" ? FILE_TYPE_EXTS[fileType] : null;
  // E14: assets written from a template have no file extension.
  if (fileType === "asset") andConditions.push({ contentType: "asset" });
  if (extList) {
    andConditions.push({
      OR: extList.map((ext) => ({
        filename: { endsWith: ext, mode: "insensitive" },
      })),
    });
  }

  // Semantic search: rank candidate documents by chunk-embedding similarity
  // to the query, scoped by the same RBAC rules as chat/recommendations, then
  // restrict the listing to that candidate set. If no embedding key is
  // configured or the embedding call fails, fall back to a plain substring
  // match so search still returns something rather than erroring out.
  let selection;
  try { selection = await facetSelection(prisma, orgId, Object.fromEntries(searchParams.getAll("facet").map(v=>v.split(":")))); }
  catch (error) { if(error.message === 'Invalid facet selection') return NextResponse.json({error:error.message},{status:400}); throw error; }
  if(searchParams.get('sourceProvider')) andConditions.push({sourceProvider:searchParams.get('sourceProvider')});
  if(searchParams.get('ownerId')) andConditions.push({ownerId:searchParams.get('ownerId')});
  andConditions.push(...selection.filters);
  const corpusWhere = { AND: [...andConditions] };
  const facets = await countFacets(prisma, selection.fields, corpusWhere);

  let rankMap = null;
  let searchEventId = null;
  const bestChunks = new Map(); // documentId → its best-matching chunk
  const trimmedSearch = searchTerm?.trim() || null;

  if (trimmedSearch) {
    let candidateIds = null;

    try {
      const apiKey = await resolveOpenAIKey({ userId: user.id, orgId });
      if (apiKey) {
        const openai = new OpenAI({ apiKey });
        const embRes = await openai.embeddings.create({
          model: "text-embedding-3-small",
          input: trimmedSearch,
        });
        const queryEmbedding = embRes.data[0].embedding;

        const { results: rows, searchEventId: eventId } = await search({
          kind: "repository",
          query: trimmedSearch,
          queryEmbedding,
          userId: user.id,
          orgId,
          limit: 200,
          isSuperAdmin: isSuperAdmin(role),
          scope: deptFilter ? "department" : "organization",
          departmentId: deptFilter,
          // Pre-limit constraint only when a filter or facet narrows the
          // listing beyond the two access conditions; otherwise the access
          // SQL inside orgSearch already gives the same set.
          eligibleDocumentIds: andConditions.length > 2
            ? (await prisma.document.findMany({ where: corpusWhere, select: { id: true } })).map((d) => d.id)
            : null,
          // D-M4 search-quality source filter reads this from the event.
          sourceProvider: searchParams.get("sourceProvider") || null,
        });

        searchEventId = eventId;
        const seen = new Set();
        candidateIds = [];
        for (const row of rows) {
          if (seen.has(row.document_id)) continue;
          seen.add(row.document_id);
          candidateIds.push(row.document_id);
          bestChunks.set(row.document_id, row); // E-9: where in the document it matched
        }
      }
    } catch (err) {
      console.error("Semantic search embedding failed, falling back to text search:", err);
    }

    if (candidateIds) {
      rankMap = new Map(candidateIds.map((id, idx) => [id, idx]));
      andConditions.push({ id: { in: candidateIds.length ? candidateIds : ["__no_match__"] } });
    } else {
      andConditions.push({
        OR: [
          { filename: { contains: trimmedSearch, mode: "insensitive" } },
          { content: { contains: trimmedSearch, mode: "insensitive" } },
          { summary: { contains: trimmedSearch, mode: "insensitive" } },
        ],
      });
    }
  }

  const where = { AND: andConditions };
  const sort = resolveSort(searchParams.get("sort"), Boolean(rankMap));

  // Documents per category for the chips, ignoring the chosen category. A
  // semantic search only ranks within the chosen category, so there the
  // other counts are unknown (null) and the page keeps the ones it had.
  const categories = rankMap && categoryCondition
    ? null
    : categoryCounts(
        (await prisma.document.groupBy({
          by: ["category"],
          where: { AND: andConditions.filter((c) => c !== categoryCondition) },
          _count: { _all: true },
        })).map((row) => ({ category: row.category, count: row._count._all }))
      );

  const documentSelect = {
    id: true,
    filename: true,
    sourceProvider: true,
    externalUrl: true,
    contentType: true,
    // E13.3: for thumbnailUrl() only; not sent.
    filePath: true,
    thumbnailPath: true,
    externalId: true,
    contentUpdatedAt: true,
    status: true,
    scope: true,
    lifecycle: true,
    category: true,
    categoryConfidence: true,
    classificationStatus: true,
    suggestedDepartmentId: true,
    departmentSuggestionConfidence: true,
    lifecycleSuggestion: true,
    lifecycleSuggestionReason: true,
    lifecycleSuggestedAt: true,
    orgId: true,
    departmentId: true,
    createdAt: true,
    user:       { select: { id: true, name: true, email: true } },
    department: { select: { id: true, name: true } },
    project:    { select: { id: true, name: true, scope: true, departmentId: true, department: { select: { id: true, name: true } } } },
    suggestedDepartment: { select: { id: true, name: true } },
    topicDocument: { select: { topic: { select: { id: true, name: true, scope: true } } } },
    projectLinks: {
      where: { status: "suggested" },
      select: {
        id: true,
        confidence: true,
        evidence: true,
        status: true,
        project: { select: { id: true, name: true, departmentId: true } },
      },
      orderBy: { confidence: "desc" },
    },
    duplicatesAsDocument: {
      where: { status: "pending" },
      select: {
        id: true, similarity: true, status: true,
        duplicateOf: { select: { id: true, filename: true } },
      },
      orderBy: { similarity: "desc" },
    },
    _count: { select: { relationshipsFrom: true, relationshipsTo: true } },
  };

  let docs, total;
  let searchRanks = null; // position in the search ranking, whatever the sort (click analytics)

  if (rankMap) {
    // Prisma can't ORDER BY an arbitrary id list, so rank in memory. The
    // candidate set is already bounded (limit: 200 above), so fetching it in
    // full before paginating is cheap.
    const allMatches = await prisma.document.findMany({ where, select: documentSelect });
    allMatches.sort((a, b) => rankMap.get(a.id) - rankMap.get(b.id));
    total = allMatches.length;
    searchRanks = new Map(allMatches.map((d, i) => [d.id, i + 1]));
    const sorted = sort === "relevance" ? allMatches : sortDocuments(allMatches, sort);
    docs = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  } else if (sort === "name") {
    const names = sortDocuments(await prisma.document.findMany({ where, select: { id: true, filename: true } }), sort);
    total = names.length;
    const ids = names.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((d) => d.id);
    const rows = new Map(
      (await prisma.document.findMany({ where: { AND: [where, { id: { in: ids } }] }, select: documentSelect })).map((d) => [d.id, d])
    );
    docs = ids.map((id) => rows.get(id)).filter(Boolean);
  } else {
    [docs, total] = await Promise.all([
      prisma.document.findMany({
        where,
        select: documentSelect,
        orderBy: sortOrderBy(sort),
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.document.count({ where }),
    ]);
  }

  // Count the final access-filtered documents, not raw semantic chunks.
  // A telemetry write failure must never fail repository browsing.
  if (searchEventId) {
    try {
      await prisma.searchEvent.updateMany({
        where: { id: searchEventId, orgId, userId: user.id },
        data: { resultCount: total },
      });
    } catch (error) {
      console.warn("Repository search metrics unavailable:", error?.message);
    }
  }

  // E-9: "matched at slide 7 / 12:34" on each search hit's card.
  const recordings = await linkedRecordings(
    docs.filter((d) => timeOf(bestChunks.get(d.id))).map((d) => d.id),
    { userId: user.id, role }
  );
  const matchOf = (d) => {
    const row = bestChunks.get(d.id);
    const at = row ? chunkLocation(row, recordings.get(d.id)) : {};
    return at.locator ? { locator: at.locator, viewerUrl: at.viewerUrl, recording: at.recording || null } : null;
  };

  return NextResponse.json({
    searchEventId,
    facets,
    categories,
    sort,
    documents: docs.map(({ filePath, thumbnailPath, externalId, ...d }) => ({
      ...d,
      thumbnailUrl: thumbnailUrl({ ...d, filePath, thumbnailPath, externalId }),
      match: matchOf(d),
      searchRank: searchRanks?.get(d.id) ?? null,
      permissions: documentPermissions(d, { userId: user.id, role, adminDeptIds }),
      relatedDocumentCount: (d._count?.relationshipsFrom || 0) + (d._count?.relationshipsTo || 0),
      _count: undefined,
      topic: d.topicDocument?.topic || null,
      topicDocument: undefined,
      createdAt: d.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
    totalPages: Math.ceil(total / PAGE_SIZE),
  });
}
