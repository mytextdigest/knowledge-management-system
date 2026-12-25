// The Knowledge Graph page's rules without React or the database: its URL,
// what is kept when a graph is too big, how it is laid out and worded.

export const RELATIONSHIPS = [
  ["related", "Related documents"],
  ["shares_topic", "Shares a topic"],
  ["shares_entity", "Mentions the same thing"],
  ["related_to_project", "Same project"],
  ["related_to_lesson", "Linked by a lesson"],
  ["references", "One mentions the other"],
  ["supersedes", "One replaces the other"],
  ["conflict", "Conflict"],
];

export function readGraphState(params) {
  const scope = params.get("scope") === "department" ? "department" : "org";
  const relationship = params.get("relationship") || "";
  return {
    scope,
    departmentId: (scope === "department" && params.get("department")) || "",
    relationship: RELATIONSHIPS.some(([key]) => key === relationship) ? relationship : "",
    suggested: params.get("suggested") === "1",
    generated: params.get("graph") === "1",
    start: params.get("start") || "",
    node: params.get("node") || "",
  };
}

export function writeGraphState(state) {
  const params = new URLSearchParams();
  if (state.scope === "department") {
    params.set("scope", "department");
    if (state.departmentId) params.set("department", state.departmentId);
  }
  if (state.relationship) params.set("relationship", state.relationship);
  if (state.suggested) params.set("suggested", "1");
  if (state.generated) {
    params.set("graph", "1");
    if (state.start) params.set("start", state.start);
    if (state.node) params.set("node", state.node);
  }
  return params.toString();
}

/** The query for GET /api/org/:orgId/knowledge-graph. */
export function graphQuery({ scope, departmentId, relationship, suggested, start }) {
  const params = new URLSearchParams(start ? { start, depth: "2" } : { overview: "1" });
  if (scope === "department") params.set("departmentId", departmentId);
  if (suggested) params.set("includeSuggested", "1");
  if (relationship) params.set("relationshipType", relationship);
  return params.toString();
}

function countConnections(edges) {
  const neighbours = new Map();
  const add = (a, b) => neighbours.set(a, (neighbours.get(a) || new Set()).add(b));
  for (const { source, target } of edges) {
    add(source, target);
    add(target, source);
  }
  return (id) => neighbours.get(id)?.size || 0;
}

/** Keeps the best connected nodes when there are too many; `startId` always stays. */
export function limitGraph(nodes, edges, { maxNodes, maxEdges, startId = null }) {
  const degree = countConnections(edges);
  const rank = (node) => (node.id === startId ? Infinity : degree(node.id));
  const kept = nodes.length > maxNodes
    ? nodes.map((node, i) => [node, i]).sort(([a, i], [b, j]) => (rank(a) === rank(b) ? i - j : rank(b) - rank(a))).slice(0, maxNodes).map(([node]) => node)
    : nodes;
  const ids = new Set(kept.map((node) => node.id));
  const between = edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target));
  return {
    nodes: kept,
    edges: between.slice(0, maxEdges),
    totalNodes: nodes.length,
    truncated: nodes.length > maxNodes || between.length > maxEdges,
  };
}

/** One line per pair of nodes, however many ways they are connected. */
export function linesBetween(edges) {
  const pairs = new Map();
  for (const edge of edges) {
    if (edge.source === edge.target) continue;
    const key = [edge.source, edge.target].sort().join("|");
    pairs.set(key, [...(pairs.get(key) || []), edge]);
  }
  return [...pairs].map(([key, list]) => ({
    key,
    source: list[0].source,
    target: list[0].target,
    kind: list.some((e) => e.type === "conflict") ? "conflict" : list.every((e) => e.provenance === "suggested") ? "suggested" : "normal",
  }));
}

/** What a node is connected to, each neighbour once with every reason. */
export function connectionsOf(id, nodes, edges) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const found = new Map();
  for (const edge of edges) {
    if (edge.source !== id && edge.target !== id) continue;
    const node = byId.get(edge.source === id ? edge.target : edge.source);
    if (!node || node.id === id) continue;
    if (!found.has(node.id)) found.set(node.id, { node, edges: [] });
    const reasons = found.get(node.id).edges;
    if (!reasons.some((e) => e.type === edge.type)) reasons.push(edge);
  }
  return [...found.values()];
}

const EDGE_TEXT = {
  belongs_to_department: "Belongs to the department",
  belongs_to_project: "Belongs to the project",
  linked_to_project: "Linked to the project",
  has_topic: "Has this topic",
  mentions: "Mentioned in the document",
  contains_decision: "Decision recorded in the document",
  contains_lesson: "Lesson recorded with the document",
  learned_from_decision: "Learned from the decision",
  lesson_for_project: "Lesson for the project",
  timeline_context: "On the same timeline",
  expert_in: "Expert in this topic",
  conflict: "The documents may contradict each other",
  related: "Related content",
};

export function describeEdge(edge) {
  const text = EDGE_TEXT[edge.type]
    || RELATIONSHIPS.find(([key]) => key === edge.type)?.[1]
    || String(edge.type || "connected").replaceAll("_", " ");
  const details = [];
  // An expertise score adds up signals and can pass 1, so it is not a percentage.
  if (edge.weight != null && edge.type === "expert_in") details.push(`expertise score ${Number(edge.weight).toFixed(2)}`);
  else if (edge.weight != null) details.push(`${Math.round(Number(edge.weight) * 100)}% confidence`);
  if (edge.provenance === "suggested") details.push("suggested, not confirmed");
  else if (edge.provenance === "inferred") details.push("worked out by KMS");
  return [text, ...details].join(" · ");
}

export function matchNodes(nodes, query) {
  const term = query.trim().toLowerCase();
  return term ? nodes.filter((node) => node.label?.toLowerCase().includes(term)) : [];
}

/** The page about a node, or null when it has none. */
export function nodeHref(orgId, node) {
  const org = `/org/${encodeURIComponent(orgId)}`;
  const id = encodeURIComponent(node.entityId);
  if (node.type === "document") return `/document?id=${id}`;
  if (node.type === "decision") return `${org}/decisions?decision=${id}`;
  if (node.type === "topic" && node.scope === "repository") return `${org}/topics/${id}`;
  return null;
}

/** A label on at most two lines, broken at spaces and at the - and _ of file names. */
export function labelLines(label, max = 20) {
  const parts = String(label).match(/[^\s_-]*[\s_-]*/g).filter(Boolean);
  let first = "";
  while (parts.length && (first + parts[0]).trimEnd().length <= max) first += parts.shift();
  const cut = (text) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
  const rest = parts.join("").trimEnd();
  if (!first) return rest.length > max ? [rest.slice(0, max), cut(rest.slice(max))] : [rest];
  return rest ? [first.trimEnd(), cut(rest)] : [first.trimEnd()];
}

// The room a node needs, with its label under it.
export const NODE_BOX = { width: 136, height: 86 };
const MIN_VIEW = { width: 860, height: 600 };

/**
 * Places the nodes so connected ones sit together and no labels overlap. The
 * same graph always gets the same picture, and selecting a node doesn't move it.
 */
export function layoutGraph(nodes, edges) {
  const degree = countConnections(edges);
  const points = nodes
    .map((node) => ({ id: node.id, degree: degree(node.id) }))
    .sort((a, b) => b.degree - a.degree || (a.id < b.id ? -1 : 1))
    .map((point, i) => ({ ...point, x: 95 * Math.sqrt(i) * Math.cos(i * 2.4), y: 65 * Math.sqrt(i) * Math.sin(i * 2.4) }));
  const byId = new Map(points.map((point) => [point.id, point]));
  const lines = linesBetween(edges).filter((l) => byId.has(l.source) && byId.has(l.target));

  const reach = 60;
  const steps = 250;
  for (let step = 0; step < steps; step++) {
    const heat = 40 * (1 - step / steps) + 1;
    for (const p of points) { p.fx = -p.x * 0.5; p.fy = -p.y * 0.8; }
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const [a, b] = [points[i], points[j]];
        const dx = a.x - b.x || 0.01;
        const dy = a.y - b.y || 0.01;
        const push = (reach * reach) / (dx * dx + dy * dy);
        a.fx += dx * push; a.fy += dy * push;
        b.fx -= dx * push; b.fy -= dy * push;
      }
    }
    for (const line of lines) {
      const [a, b] = [byId.get(line.source), byId.get(line.target)];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const pull = Math.hypot(dx, dy) / reach / Math.sqrt(Math.max(1, Math.min(a.degree, b.degree)));
      a.fx -= dx * pull; a.fy -= dy * pull;
      b.fx += dx * pull; b.fy += dy * pull;
    }
    for (const p of points) {
      const force = Math.hypot(p.fx, p.fy) || 1;
      const move = Math.min(force, heat) / force;
      p.x += p.fx * move;
      p.y += p.fy * move;
    }
  }

  // Push apart whatever still overlaps, the shorter way.
  for (let pass = 0, moved = true; moved && pass < 500; pass++) {
    moved = false;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const [a, b] = [points[i], points[j]];
        const x = NODE_BOX.width - Math.abs(a.x - b.x);
        const y = NODE_BOX.height - Math.abs(a.y - b.y);
        if (x <= 0.5 || y <= 0.5) continue;
        moved = true;
        const axis = x < y ? "x" : "y";
        const shift = ((axis === "x" ? x : y) / 2) * (a[axis] < b[axis] ? -1 : 1);
        a[axis] += shift;
        b[axis] -= shift;
      }
    }
  }

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const left = Math.min(...xs, 0) - NODE_BOX.width / 2;
  const top = Math.min(...ys, 0) - 36;
  const width = Math.max(...xs, 0) + NODE_BOX.width / 2 - left;
  const height = Math.max(...ys, 0) + 62 - top;
  const view = { width: Math.max(width, MIN_VIEW.width), height: Math.max(height, MIN_VIEW.height) };
  return {
    positions: byId,
    bounds: { ...view, x: left - (view.width - width) / 2, y: top - (view.height - height) / 2 },
  };
}
