import { prisma } from "@/lib/prisma";
import { context, reply, scope } from "@/lib/discovery/access";
import { trendingTopics } from "@/lib/landing/resolve";
import { isSuperAdmin } from "@/lib/orgGuard";
import { recentQueries } from "@/lib/search/pageState.mjs";

// The search page before a search: the caller's own recent searches, and
// topics to try (only those with documents the caller can open).
export async function GET(_req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const [events, topics] = await Promise.all([
    prisma.searchEvent.findMany({
      where: { ...scope(c), kind: "search" },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { query: true, normalizedQuery: true },
    }),
    trendingTopics(prisma, { orgId: c.orgId, userId: c.userId, superAdmin: isSuperAdmin(c.role), limit: 4 }),
  ]);
  return reply({ recent: recentQueries(events), suggestions: topics.map((t) => t.label) });
}
