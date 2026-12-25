import { context, reply } from "@/lib/discovery/access";
import { isSuperAdmin } from "@/lib/orgGuard";
import { canRecommendDocument, saveRecommendationVote } from "@/lib/recommendationSignals";

// Thumbs on a recommendation: { documentId, vote: "up" | "down" | null }.
export async function PUT(req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const body = await req.json().catch(() => null);
  const documentId = body?.documentId;
  const vote = body?.vote;
  if (typeof documentId !== "string" || !["up", "down", null].includes(vote)) return reply({ error: "Invalid feedback" }, 400);
  const target = { orgId: c.orgId, userId: c.userId, documentId };
  if (!(await canRecommendDocument({ ...target, isSuperAdmin: isSuperAdmin(c.role) }))) return reply({ error: "Not found" }, 404);
  await saveRecommendationVote({ ...target, vote });
  return reply({ documentId, vote });
}
