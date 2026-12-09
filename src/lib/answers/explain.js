// EKP E10 (F1-M1): the database side of answer confidence and explanations.
// Scoring itself is in confidence.mjs.
import { prisma } from "@/lib/prisma";
import { isSuperAdmin } from "@/lib/orgGuard";
import { searchAccessWhere, getUserPrincipals } from "@/lib/access/documentAccess";
import { getSetting } from "@/lib/settings";
import { buildExplanation, redactExplanation } from "./confidence.mjs";

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

/**
 * The explanation for an answer, from the chunks it was given (already
 * F1-filtered by retrieval) and the grouped citations built from them.
 *   citations  [{ documentId, filename, sourceProvider, contentType, locator,
 *                viewerUrl, mayBeOutdated }]
 */
export async function explainAnswer({ orgId, question, chunks, citations, db = prisma }) {
  const ids = [...new Set(citations.map((c) => c.documentId).filter(Boolean))];
  const [settings, docs, conflicts] = await Promise.all([
    getSetting(orgId, "answers.confidence"),
    ids.length
      ? db.document.findMany({
          where: { id: { in: ids }, orgId },
          select: { id: true, supersededById: true, contentUpdatedAt: true, externalModifiedAt: true, createdAt: true },
        })
      : [],
    ids.length > 1
      ? db.documentConflict.findMany({
          where: { documentAId: { in: ids }, documentBId: { in: ids }, status: { not: "dismissed" } },
          select: { documentAId: true, documentBId: true, summary: true },
          take: 20,
        })
      : [],
  ]);
  const meta = new Map(docs.map((d) => [d.id, d]));
  const documents = citations
    .filter((c) => c.documentId)
    .map((c) => {
      const d = meta.get(c.documentId);
      return {
        documentId: c.documentId,
        title: c.filename,
        sourceSystem: c.sourceProvider || "manual",
        contentType: c.contentType || "file",
        location: c.locator || null,
        link: c.viewerUrl || `/document?id=${encodeURIComponent(c.documentId)}`,
        lastUpdated: day(d?.contentUpdatedAt || d?.externalModifiedAt || d?.createdAt),
        mayBeOutdated: Boolean(c.mayBeOutdated),
        superseded: Boolean(d?.supersededById),
      };
    });
  return buildExplanation({
    question,
    chunks,
    documents,
    conflicts: conflicts.map((c) => ({ documentIds: [c.documentAId, c.documentBId], summary: c.summary })),
    settings,
  });
}

/** Of these document IDs, the ones the user can still open in chat (F1). */
export async function accessibleDocumentIds(ids, { userId, orgId, role, db = prisma }) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return [];
  const rows = await db.document.findMany({
    where: {
      id: { in: unique },
      orgId,
      ...searchAccessWhere({
        userId,
        orgId,
        isSuperAdmin: isSuperAdmin(role),
        principals: await getUserPrincipals(db, userId, { orgId }),
      }),
    },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

/**
 * Saved answers as the user may see them now (E10.2 edge case): a cited
 * document deleted, archived or made inaccessible since the answer shows as
 * "no longer available", without its title, in the citations and the panel.
 */
export async function redactMessagesForViewer(messages, { userId, orgId, role, db = prisma }) {
  const ids = messages.flatMap((m) => [
    ...(Array.isArray(m.sources) ? m.sources : []).filter((s) => s?.documentId && !s.type).map((s) => s.documentId),
    ...(m.explanation?.sources || []).map((s) => s.documentId),
  ]);
  const ok = new Set(await accessibleDocumentIds(ids, { userId, orgId, role, db }));
  return messages.map((m) => ({
    ...m,
    sources: (Array.isArray(m.sources) ? m.sources : []).map((s) =>
      s?.documentId && !s.type && !ok.has(s.documentId) ? { unavailable: true } : s
    ),
    explanation: m.explanation ? redactExplanation(m.explanation, ok) : null,
  }));
}

const REPHRASE_PROMPT = `A user asked an organization's knowledge assistant a question, and the documents found only partly match it.
Suggest up to 3 narrower, more specific questions the user could ask instead, using the document titles as hints of what the repository covers.
Each suggestion is one short question (at most 15 words). Respond with JSON only: {"questions": ["…"]}`;

/** E10.3 "Rephrase": up to 3 narrower questions. Never throws. */
export async function rephraseSuggestions(openai, question, titles = []) {
  try {
    const res = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: REPHRASE_PROMPT },
        { role: "user", content: `Question: ${question}\nDocument titles: ${titles.slice(0, 8).join("; ") || "none"}` },
      ],
      temperature: 0.4,
      max_tokens: 150,
      response_format: { type: "json_object" },
    });
    const parsed = JSON.parse(res?.choices?.[0]?.message?.content || "{}");
    return (Array.isArray(parsed.questions) ? parsed.questions : [])
      .filter((q) => typeof q === "string" && q.trim())
      .map((q) => q.trim().slice(0, 200))
      .filter((q) => q.toLowerCase() !== question.trim().toLowerCase())
      .slice(0, 3);
  } catch {
    return [];
  }
}
