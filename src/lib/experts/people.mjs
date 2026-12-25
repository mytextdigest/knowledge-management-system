// Experts page: one entry per person, made from the per-topic expertise rows.

/** Rows (one per person and topic, best score first) grouped by person. */
export function groupExperts(rows) {
  const people = new Map();
  for (const { id, name, email, ...topic } of rows) {
    if (!people.has(id)) people.set(id, { id, name, email, topics: [] });
    people.get(id).topics.push({ ...topic, score: Number(topic.score) || 0 });
  }
  return [...people.values()].map((person) => {
    person.topics.sort((a, b) => b.score - a.score);
    return {
      ...person,
      // The person's score is their best topic's: adding topics up would rank breadth over depth.
      score: person.topics[0].score,
      documentCount: person.topics.reduce((sum, t) => sum + t.documentCount, 0),
    };
  });
}

/** Which confirmation the viewer may give for a row, if any (the PATCH route enforces it). */
export function confirmationFor(row, { viewerUserId, mayConfirm }) {
  if (row.id === viewerUserId) return row.source === "inferred" ? "self_confirmed" : null;
  return mayConfirm && row.source !== "admin_confirmed" ? "admin_confirmed" : null;
}

/** The status pill for a person, from the topics listed. */
export function personStatus(topics) {
  const confirmed = topics.filter((t) => t.source !== "inferred");
  if (!confirmed.length) return { label: "Suggested · needs review", tone: "amber", dot: "bg-amber-500" };
  const label = confirmed.some((t) => t.source === "admin_confirmed") ? "Confirmed expert" : "Self-confirmed";
  const part = confirmed.length < topics.length ? ` · ${confirmed.length} of ${topics.length} topics` : "";
  return { label: label + part, tone: "green", dot: "bg-green-500" };
}

export const EXPERT_SORTS = [
  ["score", "Expertise score"],
  ["topics", "Most topics"],
  ["documents", "Most linked docs"],
  ["name", "Name"],
];
const displayName = (person) => person.name || person.email || "";
export function sortPeople(people, sort) {
  const by = {
    topics: (a, b) => b.topics.length - a.topics.length,
    documents: (a, b) => b.documentCount - a.documentCount,
    name: (a, b) => displayName(a).localeCompare(displayName(b)),
  }[sort] || (() => 0);
  return [...people].sort((a, b) => by(a, b) || b.score - a.score || displayName(a).localeCompare(displayName(b)));
}

/** Scores have no fixed maximum, so a full bar is the best score listed (at least 1). */
export const scorePercent = (score, best) => Math.round((Math.max(0, score) / Math.max(1, best)) * 100);

/** Topics to offer as example searches: ones that have experts. */
export function exampleTopics(people, limit = 5) {
  const names = [];
  // One topic per person first, then their second, …
  for (let i = 0; names.length < limit && people.some((p) => p.topics[i]); i++)
    for (const { topics } of people) if (topics[i] && !names.includes(topics[i].topic)) names.push(topics[i].topic);
  return names.slice(0, limit);
}

export function readExpertsState(params) {
  const sort = params.get("sort");
  const topicId = params.get("topicId") || "";
  return {
    query: topicId ? "" : params.get("q")?.trim() || "",
    topicId,
    departmentId: params.get("departmentId") || "",
    sort: EXPERT_SORTS.some(([key]) => key === sort) ? sort : "score",
  };
}
export function writeExpertsState({ query, topicId, departmentId, sort }) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (topicId) params.set("topicId", topicId);
  if (departmentId) params.set("departmentId", departmentId);
  if (sort !== "score") params.set("sort", sort);
  return params.toString();
}
