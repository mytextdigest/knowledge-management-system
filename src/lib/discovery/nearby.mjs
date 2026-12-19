// Centroids and names may reflect every contributing document. Only rank topics
// whose entire corpus is readable, and never return centroid or global counts.
export async function nearbyTopics(db, orgId, id, access) {
  const rows = await db.topic.findMany({
    where: {
      orgId,
      scope: "repository",
      topicDocuments: {
        some: { document: access },
        none: { document: { NOT: access } },
      },
    },
    select: { id: true, name: true, centroidEmbedding: true },
  });
  const source = rows.find((t) => t.id === id);
  const valid = (v) =>
    Array.isArray(v) && v.length > 0 && v.every(Number.isFinite);
  if (!valid(source?.centroidEmbedding)) return [];
  const a = source.centroidEmbedding;
  const norm = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  const an = norm(a);
  if (!an) return [];
  return rows
    .filter(
      (t) =>
        t.id !== id &&
        valid(t.centroidEmbedding) &&
        t.centroidEmbedding.length === a.length,
    )
    .map((t) => {
      const b = t.centroidEmbedding,
        bn = norm(b);
      return {
        id: t.id,
        name: t.name,
        score: bn ? a.reduce((s, x, i) => s + x * b[i], 0) / (an * bn) : 0,
      };
    })
    .filter((t) => Number.isFinite(t.score) && t.score >= 0.5)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, 8)
    .map(({ id, name }) => ({ id, name }));
}
