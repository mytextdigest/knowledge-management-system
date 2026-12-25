// Recommendations page: why a document is suggested, and how the reasons are mixed.
// No imports from the server, so the page uses it too.

export const FEED_LIMIT = 12;
export const VOTES = { up: "recommendation_up", down: "recommendation_down" };

/** Reason → its pill and the filter it belongs to. */
export const KINDS = {
  conflict: { label: "Conflict detected", tone: "amber", filter: "conflicts" },
  updated: { label: "Updated", tone: "blue", filter: "updated" },
  saved: { label: "Saved search", tone: "blue", filter: "saved" },
  related: { label: "Relationship graph", tone: "violet", filter: "related" },
  work: { label: "Your recent work", tone: "teal", filter: "related" },
  topic: { label: "Topic match", tone: "teal", filter: "related" },
  trending: { label: "Trending in department", tone: "green", filter: "trending" },
  popular: { label: "Popular in department", tone: "blue", filter: "trending" },
};
/** One person's visits aren't a trend. */
export const TRENDING_MIN_PEOPLE = 2;
export const departmentKind = (people) => (Number(people) >= TRENDING_MIN_PEOPLE ? "trending" : "popular");
export const FILTERS = [["all", "All"], ["related", "Related"], ["conflicts", "Conflicts"], ["trending", "Trending"], ["updated", "Updated"], ["saved", "Saved searches"]];
export const inFilter = (item, filter) => filter === "all" || KINDS[item.kind]?.filter === filter;

/**
 * One list from several, taking the best of each in turn, so one reason can't
 * crowd out the others (their scores aren't comparable). A document appears
 * once, for the first reason that suggests it.
 */
export function mixReasons(lists, { hidden = new Set(), limit = FEED_LIMIT } = {}) {
  const seen = new Set(hidden);
  const mixed = [];
  const queues = lists.map((list) => [...list]);
  while (mixed.length < limit && queues.some((q) => q.length)) {
    for (const queue of queues) {
      let next = queue.shift();
      while (next && seen.has(next.documentId)) next = queue.shift();
      if (!next) continue;
      seen.add(next.documentId);
      mixed.push(next);
      if (mixed.length === limit) break;
    }
  }
  return mixed;
}

/** The newest vote per document from interactions, newest first. */
export function latestVotes(interactions) {
  const votes = new Map();
  for (const { documentId, type } of interactions)
    if (!votes.has(documentId)) votes.set(documentId, type === VOTES.up ? "up" : "down");
  return votes;
}

// The stored summary's "Document A/B" doesn't say which file is which
// (the pair is saved in id order), so the card doesn't either.
export function conflictReason(summary, otherFilename) {
  const text = String(summary || "").trim()
    .replace(/\bDocument A\b/g, "one document")
    .replace(/\bDocument B\b/g, "the other")
    .replace(/^one document/, "One document")
    .replace(/^the other/, "The other");
  return `May disagree with “${otherFilename || "a document"}”, which you opened. ${text}`.trim();
}

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** The banner: only what really fed this list. */
export function pickedFrom({ viewedThisWeek = 0, topics = 0, savedSearches = 0, votes = 0 } = {}) {
  const parts = [
    viewedThisWeek && `${count(viewedThisWeek, "document")} you viewed this week`,
    topics && "topics from your recent chats",
    savedSearches && (savedSearches === 1 ? "your saved search" : `your ${savedSearches} saved searches`),
    votes && "your feedback",
  ].filter(Boolean);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `${list ? `Picked for you from ${list}.` : "Picked from what is happening in your departments."} Use the thumbs to tune what you see.`;
}

export function readFeedState(params) {
  const department = params.get("view") === "department";
  return {
    view: department ? "department" : "personal",
    query: department ? "" : params.get("q")?.trim() || "",
    departmentId: (department && params.get("departmentId")) || "",
  };
}
export function writeFeedState({ view, query, departmentId }) {
  const params = new URLSearchParams();
  if (view === "department") {
    params.set("view", view);
    if (departmentId) params.set("departmentId", departmentId);
  } else if (query) params.set("q", query);
  return params.toString();
}
