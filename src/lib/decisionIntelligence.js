// src/lib/decisionIntelligence.js
// FR-P3-2: detect decision-oriented chat questions and retrieve related past
// `Decision` rows as grounding evidence, the same RBAC-scoped-retrieval
// pattern as orgKeywordSearch (src/lib/vectorSearch.js) rather than a new
// unscoped query.

import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { computeBM25, tokenize } from "@/lib/keywordSearch";
import { scopeSql } from "@/lib/vectorSearch";
import { searchAccessSql } from "@/lib/access/documentAccess";
import { STATUS_LABELS, certaintyRank } from "@/lib/decisionStatus";

// Decision Extraction v2: "pending" (awaiting reviewer) and "rejected" (not a
// decision) must never reach chat grounding or the general browse/search
// surface — only the reviewer-scoped queue below. Applied as a hard filter
// inside every query in this file that isn't the review queue itself, so
// these two functions can never leak either status regardless of caller
// input (status params are validated separately at the route level).
const NON_REVIEW_STATUS_FILTER = Prisma.sql`AND dec.status NOT IN ('pending', 'rejected')`;

const DECISION_INTENT_PATTERNS = [
  /\bshould we\b/i,
  /\bshould i\b/i,
  /\bwhat('?s| is) the (right|best) (call|decision|approach|option)\b/i,
  /\bwhat do (you|we) recommend\b/i,
  /\bwhat would you recommend\b/i,
  /\bwhich (option|approach) (should|is better)\b/i,
  /\bis it (a good idea|worth it) to\b/i,
  /\bdo we need to\b/i,
  /\brecommend(ation)?\b/i,
];

export function isDecisionQuestion(question) {
  const text = String(question || "").trim();
  if (!text) return false;
  return DECISION_INTENT_PATTERNS.some((pattern) => pattern.test(text));
}

// The RBAC boundary shared by getDecisionEvidence (chat grounding) and
// getAccessibleDecisions (Rank 14 repository browse/search) — a decision is
// visible only if its source document is a published repository document in
// a department the user belongs to (or an unassigned department), or is
// attached to an org-scope project whose department the user belongs to.
// It is the same search policy chat retrieval uses (F1, src/lib/access/
// documentAccess.js), so the repository surface can never drift from what
// chat grounding already allows. See REQUIREMENTS_DECISION_INTELLIGENCE_REPOSITORY.md's
// Non-Functional Requirements.
function decisionAccessSql({ orgId, userId, isSuperAdmin }) {
  return searchAccessSql({ userId, orgId, isSuperAdmin });
}

/**
 * RBAC-scoped keyword search over Decision.statement/rationale, joined
 * through Document the same way orgKeywordSearch joins through Chunk — reuses
 * scopeSql and decisionAccessSql so a decision never surfaces to a user who
 * couldn't already see its document.
 */
export async function getDecisionEvidence({
  question,
  orgId,
  userId,
  isSuperAdmin = false,
  scope = "organization",
  departmentId = null,
  limit = 3,
}) {
  const safeQuery = String(question || "").trim();
  if (!safeQuery) return [];

  const terms = tokenize(safeQuery).slice(0, 8);
  if (terms.length === 0) return [];

  const scopeFilter = scopeSql({ scope, departmentId, userId });
  const termFilters = terms.map(
    (term) => Prisma.sql`
      (
        dec.statement ILIKE ${`%${term}%`}
        OR dec.rationale ILIKE ${`%${term}%`}
      )
    `
  );

  const candidates = await prisma.$queryRaw`
    SELECT dec.id, dec.statement, dec.rationale, dec.status, dec."statusNote", dec."decidedAt", dec."documentId",
           d.filename, d."departmentId", d."projectId", d.scope,
           dept.name AS department_name,
           proj.name AS project_name
    FROM "Decision" dec
    JOIN "Document" d ON dec."documentId" = d.id
    LEFT JOIN "Department" dept ON dept.id = d."departmentId"
    LEFT JOIN "Project" proj ON proj.id = d."projectId"
    LEFT JOIN "DepartmentMember" dm
      ON d."departmentId" = dm."departmentId" AND dm."userId" = ${userId}
    WHERE d."orgId" = ${orgId}
      ${scopeFilter}
      AND (${Prisma.join(termFilters, " OR ")})
      AND ${decisionAccessSql({ orgId, userId, isSuperAdmin })}
      ${NON_REVIEW_STATUS_FILTER}
    LIMIT 100
  `;

  if (candidates.length === 0) return [];

  return computeBM25(
    candidates.map((c) => ({ ...c, text: `${c.statement} ${c.rationale || ""}` })),
    safeQuery
  )
    .filter((c) => c.score > 0)
    .slice(0, limit)
    .map((c) => ({
      id: c.id,
      statement: c.statement,
      rationale: c.rationale,
      status: c.status,
      statusNote: c.statusNote,
      decidedAt: c.decidedAt,
      documentId: c.documentId,
      filename: c.filename,
      departmentName: c.department_name,
      projectName: c.project_name,
    }));
}

// A decision's department is its document's, else that of the document's project.
const DEPARTMENT_ID = Prisma.sql`COALESCE(d."departmentId", proj."departmentId")`;
const DECISION_JOINS = Prisma.sql`
  JOIN "Document" d ON dec."documentId" = d.id
  LEFT JOIN "Project" proj ON proj.id = d."projectId"
  LEFT JOIN "Department" dept ON dept.id = ${DEPARTMENT_ID}
`;
const placeFilter = ({ departmentId, projectId }) => Prisma.sql`
  ${departmentId ? Prisma.sql`AND ${DEPARTMENT_ID} = ${departmentId}` : Prisma.empty}
  ${projectId ? Prisma.sql`AND d."projectId" = ${projectId}` : Prisma.empty}
`;

/** Search words as SQL. A search with no usable words matches nothing, not everything. */
function searchFilter(query) {
  if (!query) return Prisma.empty;
  const terms = tokenize(query).slice(0, 8);
  if (!terms.length) return Prisma.sql`AND FALSE`;
  return Prisma.sql`AND (${Prisma.join(
    terms.map((term) => Prisma.sql`(dec.statement ILIKE ${`%${term}%`} OR dec.rationale ILIKE ${`%${term}%`})`),
    " OR "
  )})`;
}

/** Best match first; rows that only contain part of a word are kept when nothing matches better. */
function rankBySearch(rows, query) {
  const ranked = computeBM25(rows.map((r) => ({ ...r, text: `${r.statement} ${r.rationale || ""}` })), query);
  const hits = ranked.filter((r) => r.score > 0);
  return hits.length ? hits : ranked;
}

const MAX_SEARCH_RESULTS = 100;

/**
 * Rank 14 (Decision Intelligence Repository), FR-1/FR-4: org-wide browse and
 * search over decisions, RBAC-scoped by the same decisionAccessSql fragment
 * getDecisionEvidence uses for chat grounding. `query` reuses this file's
 * existing keyword-search shape (tokenize + ILIKE candidate fetch + BM25
 * rerank) rather than a second search implementation, per FR-4; without a
 * query it's a plain, filterable, paginated listing by the date shown: when
 * it was decided, else when it was captured.
 * `isReviewer`: super_admin or dept_admin; decides each row's `canReview`.
 */
export async function getAccessibleDecisions({
  orgId,
  userId,
  isSuperAdmin = false,
  isReviewer = isSuperAdmin,
  departmentId = null,
  projectId = null,
  status = null,
  from = null,
  to = null,
  query = "",
  sort = "newest",
  limit = 20,
  maxLimit = 100,
  offset = 0,
  db = prisma,
}) {
  // "pending"/"rejected" can never be requested through this path — the
  // route validates that too, but this function must be safe by construction
  // regardless of what a caller passes in (see NON_REVIEW_STATUS_FILTER).
  const statusFilter = status && status !== "pending" && status !== "rejected"
    ? Prisma.sql`AND dec.status = ${status}`
    : Prisma.empty;
  const fromFilter = from ? Prisma.sql`AND dec."decidedAt" >= ${new Date(from)}` : Prisma.empty;
  const toFilter = to ? Prisma.sql`AND dec."decidedAt" <= ${new Date(to)}` : Prisma.empty;

  const safeQuery = String(query || "").trim();
  const safeLimit = Math.max(1, Math.min(maxLimit, Number(limit) || 20));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const direction = Prisma.raw(sort === "oldest" ? "ASC" : "DESC");

  const rows = await db.$queryRaw`
    SELECT dec.id, dec.statement, dec.rationale, dec.status, dec."statusNote", dec."decidedAt",
           dec.created_at AS "createdAt", dec."reviewedAt", dec."documentId",
           dec.certainty, dec.explicitness, dec.source,
           d.filename, ${DEPARTMENT_ID} AS "departmentId", d."projectId",
           dept.name AS "departmentName", proj.name AS "projectName", proj."userId" AS "projectOwnerId",
           COALESCE(rev.name, rev.email) AS "reviewedBy",
           ${isReviewer ? reviewerScopeSql({ userId, isSuperAdmin }) : Prisma.sql`FALSE`} AS "canReview",
           ${isReviewer ? Prisma.sql`TRUE` : Prisma.sql`EXISTS (
             SELECT 1 FROM "DepartmentMember" cdm
             WHERE cdm."userId" = ${userId} AND cdm."departmentId" = ${DEPARTMENT_ID}
           )`} AS "canAddLesson"
    FROM "Decision" dec
    ${DECISION_JOINS}
    LEFT JOIN "User" rev ON rev.id = dec."reviewedById"
    WHERE d."orgId" = ${orgId}
      ${placeFilter({ departmentId, projectId })}
      ${statusFilter}
      ${fromFilter}
      ${toFilter}
      ${searchFilter(safeQuery)}
      AND ${decisionAccessSql({ orgId, userId, isSuperAdmin })}
      ${NON_REVIEW_STATUS_FILTER}
    ORDER BY COALESCE(dec."decidedAt", dec.created_at) ${direction}, dec.id
    LIMIT ${Prisma.raw(String(safeQuery ? MAX_SEARCH_RESULTS : safeLimit))}
    OFFSET ${Prisma.raw(String(safeQuery ? 0 : safeOffset))}
  `;

  const listed = safeQuery ? rankBySearch(rows, safeQuery).slice(0, safeLimit) : rows;
  const lessons = await newestLessons(listed, { userId, db });
  return listed.map(({ projectOwnerId, text, score, ...row }) => ({ ...row, lesson: lessons.get(row.id) || null }));
}

/**
 * Each decision's newest lesson: published ones for everyone who sees the
 * decision, drafts only for people who may edit them (the rules of
 * lessonAccess.js, decided from the row instead of one query per lesson).
 */
async function newestLessons(rows, { userId, db }) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const newest = new Map();
  if (!rows.length) return newest;
  const lessons = await db.lesson.findMany({
    where: { decisionId: { in: [...byId.keys()] } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, decisionId: true, topic: true, whatHappened: true, whatWorked: true,
      whatDidntWork: true, recommendation: true, status: true, authorUserId: true,
    },
  });
  for (const { decisionId, authorUserId, ...lesson } of lessons) {
    const row = byId.get(decisionId);
    const canPublish = row.canReview || row.projectOwnerId === userId;
    const canEdit = canPublish || (lesson.status !== "published" && authorUserId === userId);
    if (newest.has(decisionId) || (lesson.status !== "published" && !canEdit)) continue;
    newest.set(decisionId, { ...lesson, canEdit, canPublish });
  }
  return newest;
}

/** Counts for the Decisions page, for the same department and project as its list. */
export async function getDecisionSummary({ orgId, userId, isSuperAdmin = false, departmentId = null, projectId = null, db = prisma }) {
  const [row] = await db.$queryRaw`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE dec.status = 'active')::int AS active,
           COUNT(*) FILTER (WHERE dec.status = 'reversed')::int AS reversed,
           COUNT(*) FILTER (WHERE dec.status = 'superseded')::int AS superseded,
           COUNT(DISTINCT ${DEPARTMENT_ID})::int AS departments,
           COUNT(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM "Lesson" l WHERE l."decisionId" = dec.id AND l.status = 'published'
           ))::int AS "withLesson"
    FROM "Decision" dec
    ${DECISION_JOINS}
    WHERE d."orgId" = ${orgId}
      ${placeFilter({ departmentId, projectId })}
      AND ${decisionAccessSql({ orgId, userId, isSuperAdmin })}
      ${NON_REVIEW_STATUS_FILTER}
  `;
  return row;
}

/** Documents a reviewer can log a decision from, by name, newest first. */
export async function findReviewableDocuments({ orgId, userId, isSuperAdmin = false, query = "", limit = 20, db = prisma }) {
  const name = String(query).trim().slice(0, 200).replace(/[\\%_]/g, "\\$&");
  return db.$queryRaw`
    SELECT d.id, d.filename, dept.name AS "departmentName", proj.name AS "projectName"
    FROM "Document" d
    LEFT JOIN "Project" proj ON proj.id = d."projectId"
    LEFT JOIN "Department" dept ON dept.id = ${DEPARTMENT_ID}
    WHERE d."orgId" = ${orgId}
      ${name ? Prisma.sql`AND d.filename ILIKE ${`%${name}%`}` : Prisma.empty}
      AND ${decisionAccessSql({ orgId, userId, isSuperAdmin })}
      AND ${reviewerScopeSql({ userId, isSuperAdmin })}
    ORDER BY d.created_at DESC
    LIMIT ${Prisma.raw(String(limit))}
  `;
}

// Decision Extraction v2 (FR-4/FR-6): the review queue is scoped by
// *reviewer* standing — super_admin, or a dept_admin who is an actual admin
// member of the document's effective department — not by plain department
// membership like decisionAccessSql above. `proj` is already LEFT JOINed in
// every query below, so its departmentId is available without another join.
function reviewerScopeSql({ userId, isSuperAdmin }) {
  if (isSuperAdmin) return Prisma.sql`TRUE`;
  return Prisma.sql`
    EXISTS (
      SELECT 1 FROM "DepartmentMember" rdm
      WHERE rdm."userId" = ${userId}
        AND rdm.role = 'admin'
        AND rdm."departmentId" = COALESCE(d."departmentId", proj."departmentId")
    )
  `;
}

/**
 * Decision Extraction v2, FR-6: the reviewer's queue — decisions with
 * status "pending" or "rejected", scoped to departments the requesting user
 * can actually review (see reviewerScopeSql), never plain department
 * membership. A non-reviewer / reviewer of a different department simply
 * gets an empty list — this function is the only place pending/rejected
 * rows are ever returned.
 */
export async function getReviewQueueDecisions({
  orgId,
  userId,
  isSuperAdmin = false,
  status = "pending",
  documentId = null,
  departmentId = null,
  projectId = null,
  query = "",
  limit = 200,
  db = prisma,
}) {
  if (status !== "pending" && status !== "rejected") return [];

  const documentFilter = documentId ? Prisma.sql`AND dec."documentId" = ${documentId}` : Prisma.empty;
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 200));

  const rows = await db.$queryRaw`
    SELECT dec.id, dec.statement, dec.rationale, dec.status, dec."decidedAt", dec."documentId",
           dec.certainty, dec.explicitness, dec.score, dec.signals, dec.subject,
           dec.actors, dec.alternatives, dec.source, dec."aiStatement",
           dec."reviewedById", dec."reviewedAt", dec."reviewNote", dec.created_at,
           d.filename, ${DEPARTMENT_ID} AS "departmentId", d."projectId", d.scope,
           dept.name AS department_name,
           proj.name AS project_name
    FROM "Decision" dec
    ${DECISION_JOINS}
    WHERE d."orgId" = ${orgId}
      AND d."deletedAt" IS NULL
      AND dec.status = ${status}
      ${documentFilter}
      ${placeFilter({ departmentId, projectId })}
      ${searchFilter(String(query || "").trim())}
      AND ${reviewerScopeSql({ userId, isSuperAdmin })}
    ORDER BY d.filename ASC, dec.created_at ASC
    LIMIT ${Prisma.raw(String(safeLimit))}
  `;

  return rows
    .map((r) => ({
      id: r.id,
      statement: r.statement,
      rationale: r.rationale,
      status: r.status,
      certainty: r.certainty,
      explicitness: r.explicitness,
      score: r.score,
      signals: r.signals,
      subject: r.subject,
      actors: r.actors,
      alternatives: r.alternatives,
      source: r.source,
      aiStatement: r.aiStatement,
      reviewedById: r.reviewedById,
      reviewedAt: r.reviewedAt,
      reviewNote: r.reviewNote,
      createdAt: r.created_at,
      decidedAt: r.decidedAt,
      documentId: r.documentId,
      filename: r.filename,
      departmentId: r.departmentId,
      projectId: r.projectId,
      departmentName: r.department_name,
      projectName: r.project_name,
    }))
    // Certainty ordering (FR-6: "confirmed → likely → candidate within a
    // document") on top of the SQL's per-document/created_at ordering —
    // JS re-sort is simplest here since certaintyRank isn't expressible as a
    // plain SQL column without duplicating the tier vocabulary in SQL too.
    .sort((a, b) => {
      if (a.filename !== b.filename) return a.filename < b.filename ? -1 : 1;
      return certaintyRank(a.certainty) - certaintyRank(b.certainty);
    });
}

/**
 * Decision Extraction v2, FR-6: lightweight count for the sidebar's pending
 * review badge — same reviewer scoping as getReviewQueueDecisions, always
 * status "pending" (a reviewer needs to know what's waiting on them, not how
 * many rows they've already rejected).
 */
export async function getReviewQueueCount({ orgId, userId, isSuperAdmin = false, departmentId = null, projectId = null, db = prisma }) {
  const rows = await db.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM "Decision" dec
    ${DECISION_JOINS}
    WHERE d."orgId" = ${orgId}
      AND d."deletedAt" IS NULL
      ${placeFilter({ departmentId, projectId })}
      AND dec.status = 'pending'
      AND ${reviewerScopeSql({ userId, isSuperAdmin })}
  `;
  return rows[0]?.count ?? 0;
}

export function formatDecisionContext(decisions) {
  if (!decisions.length) return "";
  const blocks = decisions.map((d) => {
    const scopeLabel = d.projectName || d.departmentName;
    // Outcome status only worth stating when it's not the default "active" —
    // and whenever there's a statusNote explaining it, since that's the
    // whole point of a reversed/superseded decision still being cited: the
    // model should know it didn't hold, and why, not just quote it verbatim.
    const statusLabel = d.status && d.status !== "active" ? (STATUS_LABELS[d.status] || d.status) : null;
    return `- Decision (from "${d.filename}"${scopeLabel ? `, ${scopeLabel}` : ""}): "${d.statement}"${
      d.rationale ? ` — Rationale: ${d.rationale}` : ""
    }${statusLabel ? ` — Outcome: ${statusLabel}` : ""}${d.statusNote ? ` — Note: ${d.statusNote}` : ""}`;
  });
  return `Relevant past decisions:\n${blocks.join("\n")}`;
}

export const DECISION_INSTRUCTION =
  "The user's question is decision-oriented. Ground your recommendation in the past decisions listed below and explicitly cite them (by document name and statement) as evidence, rather than only retrieving them verbatim. If a decision's outcome is Reversed or Superseded, treat it as historical context, not current guidance — surface the outcome and its note rather than recommending the reversed/superseded decision itself. If none of the past decisions are actually relevant, answer from the general context instead and do not force a connection.";
