// EKP E10.3 (F1-M1): "Report a knowledge gap" from a low-confidence answer.
// Adds the answer's query to the org's KnowledgeGap list, which feeds the E30
// gap list (Analytics → Search quality and the health dashboard).
//
// The gap scan (gapScan.mjs) rebuilds query-linked gaps from SearchEvents.
// A low-confidence chat answer is one of the events it reads, so a reported
// query stays in the list after a scan; the scan just recomputes its score.

/** Same normalisation as SearchEvent.normalizedQuery. */
export function normalizeTopic(query) {
  return String(query || "").trim().replace(/\s+/g, " ").toLowerCase().slice(0, 500);
}

/** A user's report weighs like a no-result query in the gap score. */
export const REPORT_WEIGHT = 3;

/**
 * Record the report. `message` is the asker's own assistant message:
 * { id, explanation, searchEvent: { id, normalizedQuery, resultCount, confidence } | null }
 * and `question` the user's question it answered (used when no event exists).
 * Returns { gap, alreadyReported }.
 */
export async function reportKnowledgeGap(db, { orgId, message, question, now = new Date() }) {
  if (message.explanation?.gapReportedAt) return { gap: null, alreadyReported: true };
  const event = message.searchEvent || null;
  const topic = normalizeTopic(event?.normalizedQuery || question);
  if (!topic) throw new Error("No question to report");

  // Inside a caller's transaction (no $transaction on it), run in that one.
  const inTransaction = (fn) => (typeof db.$transaction === "function" ? db.$transaction(fn) : fn(db));
  return inTransaction(async (tx) => {
    const existing = await tx.knowledgeGap.findFirst({
      where: { orgId, topic: { equals: topic, mode: "insensitive" } },
      orderBy: { gapScore: "desc" },
    });
    let gap;
    if (existing) {
      const queryIds = event ? [event.id, ...existing.queryIds.filter((id) => id !== event.id)].slice(0, 50) : existing.queryIds;
      gap = await tx.knowledgeGap.update({
        where: { id: existing.id },
        data: { gapScore: existing.gapScore + REPORT_WEIGHT, queryIds },
      });
    } else {
      gap = await tx.knowledgeGap.create({
        data: {
          orgId,
          topic,
          gapScore: REPORT_WEIGHT + 2,
          occurrenceCount: 1,
          zeroCitationCount: event?.resultCount === 0 ? 1 : 0,
          lowConfidenceCount: event?.confidence === "low" ? 1 : 0,
          queryIds: event ? [event.id] : [],
        },
      });
    }
    await tx.orgMessage.update({
      where: { id: message.id },
      data: { explanation: { ...(message.explanation || {}), gapReportedAt: now.toISOString() } },
    });
    return { gap, alreadyReported: false };
  });
}
