// EKP E1 (F1-M2): the landing page as one viewer sees it.
//
// E1.4: featured documents and topics go through F1 (searchAccessSql, the
// retrieval policy search and chat use) for the viewing user. Items they
// can't open are left out silently: no placeholder, no title. A superseded
// featured document is replaced by its successor when the viewer can open
// it; a deleted, archived or draft one is hidden.

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isSuperAdmin } from "@/lib/orgGuard";
import { searchAccessSql } from "@/lib/access/documentAccess";
import { activeAnnouncements, normalizeLandingConfig } from "./config.mjs";

const MAX_SUCCESSOR_HOPS = 5;

const searchHref = (orgId, q) => `/org/${orgId}/search?q=${encodeURIComponent(q)}`;

/**
 * Pure: turns configured featured items into what the viewer sees.
 * lookups: documents (id → { id, filename, supersededById }) for every
 * featured id and successor loaded, accessibleDocIds (Set), topics
 * (id → { id, name }) the viewer may see, terms (id → { id, label }) active
 * in the org.
 */
export function resolveFeaturedItems(items, { orgId, documents, accessibleDocIds, topics, terms }) {
  const out = [];
  const seenDocs = new Set();
  for (const item of items || []) {
    const caption = item.caption || null;
    if (item.type === "link") {
      out.push({ type: "link", label: item.label, href: item.url, external: true, caption });
    } else if (item.type === "document") {
      let doc = documents.get(item.id);
      for (let hop = 0; doc?.supersededById && hop < MAX_SUCCESSOR_HOPS; hop += 1) doc = documents.get(doc.supersededById);
      if (!doc || doc.supersededById || !accessibleDocIds.has(doc.id) || seenDocs.has(doc.id)) continue;
      seenDocs.add(doc.id);
      out.push({ type: "document", id: doc.id, label: doc.filename || "Document", href: `/document?id=${doc.id}`, caption, replaced: doc.id !== item.id });
    } else if (item.type === "topic") {
      const topic = topics.get(item.id);
      if (topic) out.push({ type: "topic", id: topic.id, label: topic.name, href: searchHref(orgId, topic.name), caption });
    } else if (item.type === "term") {
      const term = terms.get(item.id);
      if (term) out.push({ type: "term", id: term.id, label: term.label, href: searchHref(orgId, term.label), caption });
    }
  }
  return out;
}

function orgDocSql(orgId) {
  // Repository documents carry orgId; org-project documents are tied to the
  // org through their project inside searchAccessSql.
  return Prisma.sql`(d."orgId" = ${orgId} OR d."projectId" IS NOT NULL)`;
}

async function loadDocuments(db, orgId, ids) {
  const documents = new Map();
  let pending = [...new Set(ids)];
  for (let hop = 0; pending.length && hop <= MAX_SUCCESSOR_HOPS; hop += 1) {
    const rows = await db.document.findMany({
      where: { id: { in: pending }, deletedAt: null },
      select: { id: true, filename: true, supersededById: true, orgId: true, projectId: true },
    });
    for (const row of rows) documents.set(row.id, row);
    pending = rows.map((r) => r.supersededById).filter((id) => id && !documents.has(id));
  }
  return documents;
}

async function accessibleIds(db, { orgId, userId, superAdmin, ids }) {
  if (!ids.length) return new Set();
  const access = searchAccessSql({ userId, orgId, isSuperAdmin: superAdmin, alias: "d" });
  const rows = await db.$queryRaw`
    SELECT d.id FROM "Document" d
    WHERE d.id IN (${Prisma.join(ids)}) AND ${orgDocSql(orgId)} AND ${access}`;
  return new Set(rows.map((r) => r.id));
}

async function visibleTopics(db, { orgId, userId, superAdmin, ids }) {
  if (!ids.length) return new Map();
  const access = searchAccessSql({ userId, orgId, isSuperAdmin: superAdmin, alias: "d" });
  const rows = await db.$queryRaw`
    SELECT DISTINCT t.id, t.name FROM "Topic" t
    JOIN "TopicDocument" td ON td."topicId" = t.id
    JOIN "Document" d ON d.id = td."documentId"
    WHERE t.id IN (${Prisma.join(ids)}) AND ${orgDocSql(orgId)} AND ${access}`;
  return new Map(rows.map((r) => [r.id, r]));
}

async function activeTerms(db, { orgId, ids }) {
  if (!ids.length) return new Map();
  const rows = await db.term.findMany({
    where: { id: { in: ids }, termSet: { orgId } },
    select: { id: true, label: true, status: true, mergedInto: { select: { id: true, label: true, status: true } } },
  });
  const map = new Map();
  for (const row of rows) {
    const term = row.mergedInto || row;
    if (term.status === "active") map.set(row.id, { id: term.id, label: term.label });
  }
  return map;
}

async function recentlyPublished(db, { orgId, userId, superAdmin, limit = 6 }) {
  const access = searchAccessSql({ userId, orgId, isSuperAdmin: superAdmin, alias: "d" });
  const rows = await db.$queryRaw`
    SELECT d.id, d.filename, d.created_at AS "createdAt" FROM "Document" d
    WHERE ${orgDocSql(orgId)} AND d."supersededById" IS NULL AND ${access}
    ORDER BY d.created_at DESC LIMIT ${limit}`;
  return rows.map((r) => ({ id: r.id, label: r.filename || "Document", href: `/document?id=${r.id}`, createdAt: r.createdAt }));
}

// Topics with the most documents the viewer can open added in the last 90
// days, then the most documents overall.
export async function trendingTopics(db, { orgId, userId, superAdmin, limit = 6 }) {
  const access = searchAccessSql({ userId, orgId, isSuperAdmin: superAdmin, alias: "d" });
  const rows = await db.$queryRaw`
    SELECT t.id, t.name, t.scope,
      COUNT(*) FILTER (WHERE d.created_at > NOW() - INTERVAL '90 days')::int AS "recentCount",
      COUNT(*)::int AS "documentCount"
    FROM "Topic" t
    JOIN "TopicDocument" td ON td."topicId" = t.id
    JOIN "Document" d ON d.id = td."documentId"
    WHERE ${orgDocSql(orgId)} AND ${access}
    GROUP BY t.id, t.name, t.scope
    ORDER BY "recentCount" DESC, "documentCount" DESC, t.name ASC
    LIMIT ${limit}`;
  return rows.map((r) => ({ id: r.id, label: r.name, scope: r.scope, documentCount: r.documentCount, href: searchHref(orgId, r.name) }));
}

/** The landing page for one viewer. `config` defaults to the saved one. */
export async function resolveLanding({ orgId, userId, role, config, db = prisma }) {
  const cfg = normalizeLandingConfig(config);
  const superAdmin = isSuperAdmin(role);
  const enabled = cfg.widgets.filter((w) => w.enabled).map((w) => w.id);
  const idsOf = (type) => cfg.featured.filter((i) => i.type === type).map((i) => i.id);

  const documents = await loadDocuments(db, orgId, idsOf("document"));
  const [accessibleDocIds, topics, terms, recent, trending] = await Promise.all([
    accessibleIds(db, { orgId, userId, superAdmin, ids: [...documents.keys()] }),
    visibleTopics(db, { orgId, userId, superAdmin, ids: idsOf("topic") }),
    activeTerms(db, { orgId, ids: idsOf("term") }),
    enabled.includes("recent") ? recentlyPublished(db, { orgId, userId, superAdmin }) : [],
    enabled.includes("trending") ? trendingTopics(db, { orgId, userId, superAdmin }) : [],
  ]);

  return {
    title: cfg.title,
    welcome: cfg.welcome,
    featured: resolveFeaturedItems(cfg.featured, { orgId, documents, accessibleDocIds, topics, terms }),
    quickLinks: cfg.quickLinks,
    announcements: enabled.includes("announcements") ? activeAnnouncements(cfg.announcements) : [],
    widgets: enabled,
    recent,
    trending,
  };
}

/** Editor picker: documents, topics and taxonomy terms matching `q` (super admin). */
export async function searchFeaturable({ orgId, userId, q, db = prisma, limit = 8 }) {
  const term = String(q || "").trim();
  if (term.length < 2) return [];
  const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const access = searchAccessSql({ userId, orgId, isSuperAdmin: true, alias: "d" });
  const [docs, topics, terms] = await Promise.all([
    db.$queryRaw`SELECT d.id, d.filename AS label FROM "Document" d
      WHERE ${orgDocSql(orgId)} AND ${access} AND d.filename ILIKE ${like}
      ORDER BY d.created_at DESC LIMIT ${limit}`,
    db.topic.findMany({ where: { orgId, name: { contains: term, mode: "insensitive" } }, select: { id: true, name: true }, take: limit }),
    db.term.findMany({ where: { termSet: { orgId }, status: "active", label: { contains: term, mode: "insensitive" } }, select: { id: true, label: true, termSet: { select: { name: true } } }, take: limit }),
  ]);
  return [
    ...docs.map((d) => ({ type: "document", id: d.id, label: d.label || "Document" })),
    ...topics.map((t) => ({ type: "topic", id: t.id, label: t.name })),
    ...terms.map((t) => ({ type: "term", id: t.id, label: t.label, detail: t.termSet?.name })),
  ];
}

/** Labels for the editor's saved featured items (super admin; no access filter). */
export async function describeFeatured({ orgId, items, db = prisma }) {
  const ids = (type) => items.filter((i) => i.type === type).map((i) => i.id);
  const [docs, topics, terms] = await Promise.all([
    ids("document").length ? db.document.findMany({ where: { id: { in: ids("document") } }, select: { id: true, filename: true, deletedAt: true, lifecycle: true, supersededById: true, departmentId: true, department: { select: { name: true } } } }) : [],
    ids("topic").length ? db.topic.findMany({ where: { id: { in: ids("topic") }, orgId }, select: { id: true, name: true } }) : [],
    ids("term").length ? db.term.findMany({ where: { id: { in: ids("term") }, termSet: { orgId } }, select: { id: true, label: true, status: true } }) : [],
  ]);
  const out = {};
  for (const d of docs) {
    const notes = [];
    if (d.deletedAt) notes.push("deleted");
    else if (d.lifecycle !== "published") notes.push(d.lifecycle);
    if (d.supersededById) notes.push("superseded: members see the newer version");
    if (d.department?.name) notes.push(`${d.department.name} only`);
    out[`document:${d.id}`] = { label: d.filename || "Document", note: notes.join(" · ") || null };
  }
  for (const t of topics) out[`topic:${t.id}`] = { label: t.name, note: null };
  for (const t of terms) out[`term:${t.id}`] = { label: t.label, note: t.status === "active" ? null : t.status };
  return out;
}
