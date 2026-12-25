// Rules behind the Knowledge Graph page (src/lib/knowledgeGraphView.mjs).
// Run: node --import ./scripts/task-12/register-alias-hook.mjs --test scripts/ui/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  connectionsOf, describeEdge, graphQuery, labelLines, layoutGraph, limitGraph, linesBetween, matchNodes, NODE_BOX, nodeHref, readGraphState, RELATIONSHIPS, writeGraphState,
} from "../../src/lib/knowledgeGraphView.mjs";
import { classifyRelationship } from "../../src/lib/relationshipScoringPolicy.mjs";

const node = (id, more) => ({ id, entityId: id, type: "document", label: id, ...more });
const edge = (source, target, more) => ({ source, target, type: "has_topic", provenance: "explicit", ...more });
const defaults = readGraphState(new URLSearchParams());

test("the page's URL keeps the view and ignores bad values", () => {
  const state = { scope: "department", departmentId: "d", relationship: "conflict", suggested: true, generated: true, start: "topic:t", node: "document:a" };
  assert.deepEqual(readGraphState(new URLSearchParams(writeGraphState(state))), state);
  assert.equal(writeGraphState(defaults), "");
  assert.deepEqual(readGraphState(new URLSearchParams("scope=x&relationship=x&department=d")), defaults);
});

test("the graph request carries the scope and filters", () => {
  assert.equal(graphQuery(defaults), "overview=1");
  assert.equal(graphQuery({ scope: "department", departmentId: "d", relationship: "related", suggested: true, start: "a" }), "start=a&depth=2&departmentId=d&includeSuggested=1&relationshipType=related");
});

test("every kind of relationship KMS records can be filtered on", () => {
  const offered = RELATIONSHIPS.map(([key]) => key);
  const examples = [
    ...[{}, { lessonEvidence: 1 }, { projectContext: 1 }, { entityOverlap: 1 }, { topicOverlap: 1 }].map((signals) => ({ signals })),
    { content: "see safety-manual", otherName: "safety-manual.pdf" },
    { content: "this replaces the old one" },
  ];
  const kinds = new Set(examples.map(classifyRelationship));
  assert.equal(kinds.size, 7);
  for (const kind of kinds) assert.ok(offered.includes(kind), kind);
});

test("too many nodes: the best connected stay, and always the one explored from", () => {
  const nodes = ["loose", "start", "leaf", "hub", "b", "c"].map((id) => node(id));
  const edges = [edge("hub", "b"), edge("hub", "c"), edge("hub", "leaf"), edge("b", "c")];
  const result = limitGraph(nodes, edges, { maxNodes: 4, maxEdges: 2, startId: "start" });
  assert.deepEqual(result.nodes.map((n) => n.id), ["start", "hub", "b", "c"]);
  assert.equal(result.edges.length, 2);
  assert.deepEqual([result.totalNodes, result.truncated], [6, true]);
  assert.equal(limitGraph(nodes, edges, { maxNodes: 6, maxEdges: 4 }).truncated, false);
});

test("nodes connected in several ways get one line and one entry", () => {
  const edges = [edge("a", "b", { provenance: "suggested" }), edge("b", "a", { type: "conflict", provenance: "conflict" }), edge("a", "b", { type: "conflict" }), edge("a", "c", { provenance: "suggested" }), edge("a", "a")];
  assert.deepEqual(linesBetween(edges).map((l) => l.kind), ["conflict", "suggested"]);
  const found = connectionsOf("a", [node("a"), node("b"), node("c")], edges);
  assert.deepEqual(found.map((c) => [c.node.id, c.edges.length]), [["b", 2], ["c", 1]]);
});

test("why it is connected: a score is not shown as a percentage", () => {
  assert.equal(describeEdge(edge("a", "b", { type: "expert_in", weight: 1.756, provenance: "inferred" })), "Expert in this topic · expertise score 1.76 · worked out by KMS");
  assert.equal(describeEdge(edge("a", "b", { type: "related", weight: 0.42 })), "Related content · 42% confidence");
  assert.equal(describeEdge(edge("a", "b", { type: "some_new_kind" })), "some new kind");
});

test("only nodes with a page of their own can be opened", () => {
  assert.equal(nodeHref("o", node("a b")), "/document?id=a%20b");
  assert.equal(nodeHref("o", node("d", { type: "decision" })), "/org/o/decisions?decision=d");
  assert.equal(nodeHref("o", node("t", { type: "topic", scope: "repository" })), "/org/o/topics/t");
  assert.equal(nodeHref("o", node("t", { type: "topic", scope: "project" })), null);
  assert.equal(nodeHref("o", node("e", { type: "expert" })), null);
});

test("search ignores case and an empty search finds nothing", () => {
  assert.equal(matchNodes([node("Safety"), node("x")], " SAFE ").length, 1);
  assert.equal(matchNodes([node("Safety")], "  ").length, 0);
});

test("labels take at most two short lines", () => {
  assert.deepEqual(labelLines("Finance"), ["Finance"]);
  assert.deepEqual(labelLines("grounding-cluster-bulletin.txt"), ["grounding-cluster-", "bulletin.txt"]);
  assert.deepEqual(labelLines("Grounding Cluster Inspection Policy"), ["Grounding Cluster", "Inspection Policy"]);
  for (const label of ["x".repeat(60), "a b ".repeat(40), "", "---", "someone.with.a.long.name@example.test"]) {
    const lines = labelLines(label);
    assert.ok(lines.length <= 2 && lines.every((line) => line.length <= 20), label);
  }
});

test("the full 75-node map has no overlapping labels, stays in bounds and is always the same", () => {
  const nodes = Array.from({ length: 75 }, (_, i) => node(`n${i}`));
  const shapes = {
    star: nodes.slice(1).map((n) => edge("n0", n.id)),
    clusters: nodes.slice(5).map((n, i) => edge(`n${i % 5}`, n.id)),
    loose: [],
  };
  for (const [name, edges] of Object.entries(shapes)) {
    const { positions, bounds } = layoutGraph(nodes, edges);
    const points = [...positions.values()];
    for (const [i, a] of points.entries()) {
      assert.ok(a.x >= bounds.x && a.x <= bounds.x + bounds.width && a.y >= bounds.y && a.y <= bounds.y + bounds.height, name);
      for (const b of points.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) > NODE_BOX.width - 4 || Math.abs(a.y - b.y) > NODE_BOX.height - 4, `${name}: ${a.id} on ${b.id}`);
    }
    assert.deepEqual(layoutGraph(nodes, edges).bounds, bounds);
  }
  assert.ok(layoutGraph([node("one")], []).bounds.width > 0);
});
