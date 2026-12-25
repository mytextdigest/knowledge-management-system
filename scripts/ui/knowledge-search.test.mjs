// Rules behind the Knowledge Search page (src/lib/search/modes.mjs, pageState.mjs).
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/ui/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { retrievalInputs, searchMode, usesEmbeddings } from "../../src/lib/search/modes.mjs";
import { readSearchState, recentQueries, snippet, writeSearchState } from "../../src/lib/search/pageState.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const input = { query: "q", queries: ["q", "q2"], embeddings: [[1], [2]] };

test("hybrid keeps the full retrieval; unknown modes are hybrid", () => {
  assert.equal(searchMode("nope"), "hybrid");
  assert.equal(searchMode(undefined), "hybrid");
  assert.deepEqual(retrievalInputs("hybrid", input), { queries: ["q", "q2"], embeddings: [[1], [2]], exactTermQuestion: "q", ontologyEnabled: true });
  assert.equal(retrievalInputs("hybrid", { ...input, ontologyEnabled: false }).ontologyEnabled, false);
});

test("keyword uses only the words typed and no AI key; semantic uses only meaning", () => {
  const keyword = retrievalInputs("keyword", input);
  assert.deepEqual([keyword.queries, keyword.embeddings, keyword.ontologyEnabled, keyword.relatedDocuments], [["q"], [], false, false]);
  assert.equal(usesEmbeddings("keyword"), false);
  const semantic = retrievalInputs("semantic", input);
  assert.deepEqual([semantic.queries, semantic.exactTermQuestion, semantic.embeddings.length, semantic.relatedDocuments], [[], null, 2, false]);
  assert.equal(usesEmbeddings("semantic") && usesEmbeddings("hybrid"), true);
});

test("the page's URL keeps the whole search and ignores bad values", () => {
  const state = { query: "a & b", mode: "keyword", scope: "department", filters: { departmentId: "d", dateFrom: "2026-01-01" }, facets: { f1: "t1" } };
  assert.deepEqual(readSearchState(new URLSearchParams(writeSearchState(state))), state);
  const start = { query: "", mode: "hybrid", scope: "organization", filters: {}, facets: {} };
  assert.equal(writeSearchState(start), "");
  assert.deepEqual(readSearchState(new URLSearchParams("mode=x&scope=y&facet=broken&category=SOPs")), start);
});

test("snippets start near the first searched word and mark it", () => {
  const long = `${"intro words ".repeat(60)}the Transformer needs oil. ${"more text ".repeat(60)}`;
  const parts = snippet(long, "transformer maintenance");
  assert.deepEqual(parts.filter((p) => p.match).map((p) => p.text), ["Transformer"]);
  assert.ok(parts[0].text.startsWith("…") && parts.map((p) => p.text).join("").length <= 322);
  assert.deepEqual(snippet("plain text", "the (a+"), [{ text: "plain text", match: false }]);
  assert.deepEqual(snippet(null, "x"), []);
  assert.equal(snippet("C++ (draft)", "draft)*").find((p) => p.match).text, "draft");
});

test("recent searches: newest first, no repeats", () => {
  const e = (query) => ({ query, normalizedQuery: query.toLowerCase() });
  assert.deepEqual(recentQueries([e("B"), e("a"), e("b"), e("c")], 2), ["B", "a"]);
});

test("shortcuts show only the caller's own searches", () => {
  assert.match(read("src/app/api/org/[orgId]/search/shortcuts/route.js"), /where: \{ \.\.\.scope\(c\), kind: "search" \}/);
  assert.match(read("src/lib/discovery/access.js"), /export function scope\(c\) \{\s+return \{\s+orgId: c\.orgId,\s+userId: c\.userId,/);
});
