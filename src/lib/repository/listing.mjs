// Pure rules for the Knowledge Repository listing: sorting, category counts,
// and what each person may do with a document. Shared by the API and the page,
// so no "@/..." imports.

export const CATEGORIES = [
  "Policies", "SOPs", "Reports", "Meeting Knowledge",
  "Product Knowledge", "Historical Documents", "Other",
];

// Filter value for documents with no category (category is null in the database).
export const UNCATEGORIZED = "Uncategorized";

export const categoryWhere = (category) => ({ category: category === UNCATEGORIZED ? null : category });

export const SORTS = [
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["name", "Name"],
  ["confidence", "Confidence"],
];

/** The sort to apply: best match while searching unless one was chosen, else newest. */
export function resolveSort(sort, searching) {
  if (SORTS.some(([key]) => key === sort)) return sort;
  return searching ? "relevance" : "newest";
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const time = (doc) => new Date(doc.createdAt).getTime();
const COMPARE = {
  newest: (a, b) => time(b) - time(a),
  oldest: (a, b) => time(a) - time(b),
  // The database orders names by byte ("Zebra" before "apple"), hence here.
  name: (a, b) => collator.compare(a.filename || "", b.filename || ""),
  confidence: (a, b) => (b.categoryConfidence ?? -1) - (a.categoryConfidence ?? -1),
};

/** A sorted copy; ties break by id so pages never overlap. */
export const sortDocuments = (docs, sort) => [...docs].sort((a, b) => COMPARE[sort](a, b) || byId(a, b));

/** Prisma orderBy for the sorts the database can do; null for name. */
export function sortOrderBy(sort) {
  if (sort === "name") return null;
  if (sort === "oldest") return [{ createdAt: "asc" }, { id: "asc" }];
  if (sort === "confidence") return [{ categoryConfidence: { sort: "desc", nulls: "last" } }, { id: "asc" }];
  return [{ createdAt: "desc" }, { id: "asc" }];
}

/** groupBy rows ({ category, count }) → chips in the taxonomy's order, Uncategorized last. */
export function categoryCounts(rows) {
  const counts = new Map();
  for (const { category, count } of rows) {
    const name = category || UNCATEGORIZED;
    counts.set(name, (counts.get(name) || 0) + count);
  }
  const extra = [...counts.keys()].filter((c) => c !== UNCATEGORIZED && !CATEGORIES.includes(c)).sort();
  return [...CATEGORIES, ...extra, UNCATEGORIZED]
    .filter((name) => counts.get(name))
    .map((name) => ({ name, count: counts.get(name) }));
}

// Mirrors api/documents/[id]/lifecycle. in_review has no manual transitions:
// the approval workflow moves it (document page → Workflow).
const TRANSITIONS = {
  draft: { published: ["super_admin", "dept_admin"] },
  published: { archived: ["super_admin", "dept_admin"], retired: ["super_admin"], draft: ["super_admin"] },
  archived: { retired: ["super_admin"], published: ["super_admin"], draft: ["super_admin"] },
  retired: { published: ["super_admin"], draft: ["super_admin"] },
};

/** Lifecycle states someone with this role can move a document to. */
export const allowedTransitions = (lifecycle, lifecycleRole) =>
  Object.entries(TRANSITIONS[lifecycle] || {})
    .filter(([, roles]) => roles.includes(lifecycleRole))
    .map(([state]) => state);

/**
 * What a person may do with a listed document, so the page offers only what
 * the update endpoints accept (they check again). The listing has already
 * applied the document's source permissions.
 */
export function documentPermissions(doc, { userId, role, adminDeptIds = [] }) {
  const isSuper = role === "super_admin";
  const isDeptAdmin = role === "dept_admin";
  const isOwner = doc.user?.id === userId;
  const administers = (id) => isDeptAdmin && Boolean(id) && adminDeptIds.includes(id);
  const canChangeLifecycle = doc.scope === "repository" && (isSuper || administers(doc.departmentId));
  return {
    // PATCH classification (canManageDocument)
    classify: isOwner || isSuper || administers(doc.departmentId ?? doc.project?.departmentId),
    // PATCH duplicates/[duplicateId]: refuses dept admins today (it doesn't load the document id).
    reviewDuplicates: isOwner || isSuper,
    // PATCH project-links/[linkId] (canManageProjectLink)
    reviewProjects: Boolean(doc.orgId) && (isOwner || isSuper || isDeptAdmin),
    // PATCH lifecycle: the role to pass to allowedTransitions, or null.
    lifecycleRole: canChangeLifecycle ? role : null,
  };
}
