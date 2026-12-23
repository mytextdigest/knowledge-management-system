// Knowledge Search page: its URL, and how a result's text is shown.
import { filterKeys, restoreFacetSelection } from "../discovery/filters.mjs";
import { searchMode } from "./modes.mjs";

const SCOPES = ["organization", "department", "personal"];
export const SEARCH_FILTERS = filterKeys.filter((key) => key !== "category");

export function readSearchState(params) {
  let facets = {};
  try { facets = { ...restoreFacetSelection(params) }; } catch { /* a malformed link: search without facets */ }
  const scope = params.get("scope");
  return {
    query: params.get("q")?.trim() || "",
    mode: searchMode(params.get("mode")),
    scope: SCOPES.includes(scope) ? scope : "organization",
    filters: Object.fromEntries(SEARCH_FILTERS.filter((key) => params.get(key)).map((key) => [key, params.get(key)])),
    facets,
  };
}

export function writeSearchState({ query, mode, scope, filters, facets }) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (mode !== "hybrid") params.set("mode", mode);
  if (scope !== "organization") params.set("scope", scope);
  for (const key of SEARCH_FILTERS) if (filters[key]) params.set(key, filters[key]);
  for (const [field, term] of Object.entries(facets)) params.append("facet", `${field}:${term}`);
  return params.toString();
}

const COMMON = new Set("the and for are was were with from that this what when where which who how why does did can has have our your not all any into about".split(" "));
function wordPattern(query) {
  const words = [...new Set(String(query || "").toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) || [])]
    .filter((word) => word.length > 2 && !COMMON.has(word))
    .sort((a, b) => b.length - a.length);
  return words.length ? new RegExp(`(${words.join("|")})`, "giu") : null;
}

/** The part of a passage around the first searched word, as [{ text, match }]. */
export function snippet(passage, query, length = 320) {
  const text = String(passage || "").replace(/\s+/g, " ").trim();
  const pattern = wordPattern(query);
  const first = pattern ? text.search(pattern) : -1;
  let start = first > length / 2 ? first - Math.round(length / 4) : 0;
  if (start) start = text.indexOf(" ", start) + 1 || start;
  if (start > first && first >= 0) start = first;
  const cut = `${start ? "…" : ""}${text.slice(start, start + length)}${start + length < text.length ? "…" : ""}`;
  if (!pattern) return cut ? [{ text: cut, match: false }] : [];
  return cut.split(pattern).map((part, i) => ({ text: part, match: i % 2 === 1 })).filter((part) => part.text);
}

/** One row per different query, newest first. `events` are newest first. */
export function recentQueries(events, limit = 5) {
  const seen = new Set();
  const recent = [];
  for (const { query, normalizedQuery } of events) {
    if (seen.has(normalizedQuery)) continue;
    seen.add(normalizedQuery);
    recent.push(query);
    if (recent.length === limit) break;
  }
  return recent;
}
