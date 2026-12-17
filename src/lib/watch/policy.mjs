export const discoveryTypes = [
  "watch.document_changed",
  "watch.new_match",
  "saved_search.new_results",
];
export const defaultEmail = (type) =>
  !["watch.new_match", "saved_search.new_results"].includes(type);
export const hourAgo = (now) => new Date(now.getTime() - 3600000);
export const termMatches = (term, id) =>
  term.status === "active" && (term.id === id || term.ancestorIds.includes(id));
// Keep the org boundary and published-only discovery policy explicit.
export function discoveryScope(orgId, userId, admin, lifecycle = "published") {
  const member = admin ? {} : { department: { members: { some: { userId } } } };
  return {
    deletedAt: null,
    lifecycle,
    OR: [
      {
        scope: "repository",
        orgId,
        ...(admin ? {} : { OR: [{ departmentId: null }, member] }),
      },
      { project: { scope: "org", orgId, ...member } },
    ],
  };
}
export function groupUpdates(rows) {
  const groups = new Map();
  for (const row of rows) {
    const hour = new Date(row.createdAt).toISOString().slice(0, 13);
    const key = `${row.type}:${hour}`;
    const existing = groups.get(key);
    if (existing) existing.count++;
    else groups.set(key, { ...row, count: 1 });
  }
  return [...groups.values()];
}
// Initial cosine distance cutoff; tune against live Knowledge Search acceptance.
export const MAX_MATCH_DISTANCE = 0.6;

// Missing or nonnumeric distances must never be treated as perfect matches.
export function validMatchDistance(value) {
  return (
    (typeof value === "number" ||
      (typeof value === "string" && value.trim() !== "")) &&
    Number.isFinite(Number(value)) &&
    Number(value) >= 0 &&
    Number(value) <= MAX_MATCH_DISTANCE
  );
}

// A user run advances the lower bound even if a scheduled scan was in flight.
export function scanSince(search) {
  return new Date(
    Math.max(
      ...[search.createdAt, search.lastRunAt, search.lastSeenAt]
        .filter(Boolean)
        .map((value) => new Date(value).getTime()),
    ),
  );
}

export function newMatchIds(search, rows) {
  const existing = new Set(search.newDocumentIds || []);
  return [...new Set(rows.map((row) => row.id))].filter(
    (id) => !existing.has(id),
  );
}

// Scope the watch lookup to actual active term additions and the affected topic.
export function watchTargets(document, kind, changes = {}) {
  const explicit =
    kind === "match" &&
    (changes.addedTermIds !== undefined || changes.addedTopicId !== undefined);
  const terms = document.terms.filter(
    (t) =>
      t.term.status === "active" &&
      (!explicit || changes.addedTermIds?.includes(t.termId)),
  );
  const termIds = [
    ...new Set(terms.flatMap((t) => [t.termId, ...t.term.ancestorIds])),
  ];
  const topicId = explicit
    ? changes.addedTopicId
    : document.topicDocument?.topicId;
  return [
    { targetType: "document", targetId: document.id },
    ...(termIds.length
      ? [{ targetType: "term", targetId: { in: termIds } }]
      : []),
    ...(topicId ? [{ targetType: "topic", targetId: topicId }] : []),
  ];
}

export function addedAcceptedTermIds(ids, current) {
  return ids.filter(
    (id) => !current.some((t) => t.termId === id && t.status === "accepted"),
  );
}

export function isEventActor(watch, document, actorId) {
  return watch.userId === (actorId ?? document.userId);
}
