import { prisma } from "../prisma.mjs";
import { documentAclWhere, getUserPrincipals } from "../access/documentAcl.js";
import { ensureFreshPrincipals } from "../identity/entraIdentity.js";
import { aggregateMatch, aggregateChange } from "./aggregate.js";
import { notify } from "../notifications/notify.js";
import {
  termMatches,
  discoveryScope,
  watchTargets,
  isEventActor,
} from "./policy.mjs";
export async function recipientWhere(db, orgId, userId) {
  const member = await db.organizationMember.findUnique({
    where: { orgId_userId: { orgId, userId } },
  });
  if (!member) return null;
  await ensureFreshPrincipals(db, userId);
  const admin = member.role === "super_admin";
  return {
    AND: [
      discoveryScope(orgId, userId, admin),
      documentAclWhere({
        principals: await getUserPrincipals(db, userId, { orgId }),
        isSuperAdmin: admin,
      }),
    ],
  };
}
export async function emitDocumentEvent(doc, kind, actorId, changes = {}) {
  try {
    const d = await prisma.document.findUnique({
      where: { id: doc.id },
      include: {
        project: true,
        terms: { where: { status: "accepted" }, include: { term: true } },
        topicDocument: true,
      },
    });
    const orgId = d?.orgId || d?.project?.orgId;
    if (!orgId || d.deletedAt) return;
    const watches = await prisma.watch.findMany({
      where: { orgId, OR: watchTargets(d, kind, changes) },
    });
    const now = new Date();
    for (const w of watches) {
      if (isEventActor(w, d, actorId)) continue;
      const direct = w.targetType === "document";
      if (direct && kind === "match") continue;
      if (!direct && !["published", "match"].includes(kind)) continue;
      if (
        !direct &&
        (d.lifecycle !== "published" ||
          !(w.targetType === "term"
            ? d.terms.some((t) => termMatches(t.term, w.targetId))
            : d.topicDocument?.topicId === w.targetId))
      )
        continue;
      const access = await recipientWhere(prisma, orgId, w.userId);
      if (!access) continue;
      // Archived/retired direct events use the same department/ACL restrictions, with lifecycle widened only to the event state.
      if (direct && ["archived", "retired", "superseded"].includes(d.lifecycle))
        access.AND[0].lifecycle = d.lifecycle;
      if (
        !(await prisma.document.findFirst({
          where: { AND: [access, { id: d.id }] },
          select: { id: true },
        }))
      )
        continue;
      const hubLink = `/org/${orgId}/${w.targetType === "term" ? "terms" : "topics"}/${encodeURIComponent(w.targetId)}`;
      if (!direct) {
        const first = await aggregateMatch(prisma, w, d.id, hubLink, now);
        if (first)
          await notify({
            orgId,
            userIds: [w.userId],
            type: "watch.new_match",
            title: "New match in your watchlist",
            body: "New matching documents are available in your watchlist.",
            link: hubLink,
            emailOnly: true,
          });
        continue;
      }
      let destination = d.id;
      if (direct && kind === "superseded" && d.supersededById) {
        const replacementAccess = await recipientWhere(prisma, orgId, w.userId);
        if (
          replacementAccess &&
          (await prisma.document.findFirst({
            where: { AND: [replacementAccess, { id: d.supersededById }] },
            select: { id: true },
          }))
        )
          destination = d.supersededById;
      }
      const link = `/document?id=${encodeURIComponent(destination)}`;
      const first = await aggregateChange(prisma, w, kind, link, now);
      if (first)
        await notify({
          orgId,
          userIds: [w.userId],
          type: "watch.document_changed",
          title: "Followed document changed",
          body: `Document ${kind}.`,
          link,
          emailOnly: true,
        });
    }
  } catch (e) {
    console.error("Watch event failed:", e.message);
  }
}
