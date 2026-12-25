import { prisma } from "@/lib/prisma";
import { AUDIT_EVENTS } from "@/lib/audit/events";
import { UPCOMING_DAYS } from "@/lib/taskList.mjs";
import { addDays, matchesPolicy, reviewerFor } from "./reviewCycles.mjs";

// Periodic reviews that are on their way. A ReviewRecord exists only once the
// scheduled scan (reviewScan.js) finds the document due, so what comes next is
// worked out here by the scan's own rules.

const DOCUMENT = {
  id: true, filename: true, contentType: true, lifecycle: true, lifecycleSuggestion: true, lifecycleSuggestionReason: true,
  ownerId: true, departmentId: true, category: true, createdAt: true, lastReviewedAt: true, nextReviewAt: true,
  stewards: { select: { userId: true } },
};
const live = { scope: "repository", deletedAt: null, lifecycle: "published" };

/** The review this person has to do on a document by `until`, or null. */
export function plannedReview(doc, policies, { userId, until }) {
  const policy = policies.find((p) => matchesPolicy(doc, p));
  if (!policy || reviewerFor(doc, policy) !== userId) return null;
  const dueAt = doc.nextReviewAt || addDays(doc.lastReviewedAt || doc.createdAt, policy.intervalDays);
  return new Date(dueAt) <= until ? { policy, dueAt: new Date(dueAt) } : null;
}

const activePolicies = (db, orgId) => db.reviewPolicy.findMany({ where: { orgId, active: true }, orderBy: { createdAt: "asc" } });

export async function upcomingReviews({ orgId, userId, now = new Date(), db = prisma }) {
  const policies = await activePolicies(db, orgId);
  if (!policies.length) return [];
  const until = addDays(now, UPCOMING_DAYS);
  const documents = await db.document.findMany({
    where: {
      orgId, ...live,
      AND: [
        { OR: [{ ownerId: userId }, { stewards: { some: { userId } } }] },
        { OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: until } }] },
      ],
      reviewRecords: { none: { status: "pending" } },
    },
    select: DOCUMENT,
    orderBy: { createdAt: "asc" },
    take: 2000,
  });
  return documents
    .flatMap((doc) => {
      const planned = plannedReview(doc, policies, { userId, until });
      if (!planned) return [];
      const { id, filename, contentType, lifecycle, lifecycleSuggestion, lifecycleSuggestionReason } = doc;
      return [{
        id: null, // no record yet: startReview makes it
        status: "pending", documentId: id, dueAt: planned.dueAt,
        policy: { name: planned.policy.name, intervalDays: planned.policy.intervalDays },
        document: { id, filename, contentType, lifecycle, lifecycleSuggestion, lifecycleSuggestionReason, deletedAt: null },
      }];
    })
    .sort((a, b) => a.dueAt - b.dueAt)
    .slice(0, 100);
}

/** Opens a coming review early, for its own reviewer. Returns its record, or null when there is none to do. */
export async function startReview({ orgId, userId, documentId, now = new Date(), db = prisma }) {
  return db.$transaction(async (tx) => {
    const open = await tx.reviewRecord.findFirst({ where: { orgId, documentId, status: "pending" }, select: { id: true, reviewerId: true } });
    if (open) return open.reviewerId === userId ? { id: open.id } : null;
    const doc = await tx.document.findFirst({ where: { id: documentId, orgId, ...live }, select: DOCUMENT });
    if (!doc) return null;
    const planned = plannedReview(doc, await activePolicies(tx, orgId), { userId, until: addDays(now, UPCOMING_DAYS) });
    if (!planned) return null;
    const record = await tx.reviewRecord.create({
      data: { orgId, documentId, policyId: planned.policy.id, reviewerId: userId, dueAt: planned.dueAt },
      select: { id: true },
    });
    await tx.document.update({ where: { id: documentId }, data: { nextReviewAt: planned.dueAt } });
    await tx.auditLog.create({
      data: { orgId, actorUserId: userId, action: AUDIT_EVENTS.REVIEW_STARTED, entityType: "document", entityId: documentId, metadata: { reviewId: record.id, policyId: planned.policy.id, early: planned.dueAt > now } },
    });
    return record;
  }, { isolationLevel: "Serializable" });
}
