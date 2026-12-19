import { hourAgo } from "./policy.mjs";
// Serialize each watch across worker and web processes. Keep the claim and
// in-app persistence in the same transaction; email is sent after commit.
export async function aggregateMatch(db, watch, documentId, link, now) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Watch" WHERE id = ${watch.id} FOR UPDATE`;
    const w = await tx.watch.findUnique({ where: { id: watch.id } });
    if (!w || w.orgId !== watch.orgId || w.userId !== watch.userId)
      return false;
    const first = !w.lastNotifiedAt || w.lastNotifiedAt <= hourAgo(now);
    const ids = first ? [] : w.burstDocumentIds;
    if (ids.includes(documentId)) return false;
    const next = [...ids, documentId];
    const pref = await tx.notificationPreference.findUnique({
      where: { userId_type: { userId: w.userId, type: "watch.new_match" } },
    });
    const body = `${next.length} new documents match your watchlist.`;
    let notificationId = first ? null : w.burstNotificationId;
    if (pref?.inApp !== false) {
      // Re-surface the grouped notice: unread again and back at the top.
      const updated = notificationId
        ? await tx.notification.updateMany({
            where: { id: notificationId, orgId: w.orgId, userId: w.userId },
            data: { body, readAt: null, createdAt: now },
          })
        : { count: 0 };
      if (!updated.count) {
        const n = await tx.notification.create({
          data: {
            orgId: w.orgId,
            userId: w.userId,
            type: "watch.new_match",
            title: "New match in your watchlist",
            body,
            link,
          },
        });
        notificationId = n.id;
      }
    }
    await tx.watch.update({
      where: { id: w.id },
      data: {
        lastNotifiedAt: first ? now : w.lastNotifiedAt,
        burstDocumentIds: next,
        burstNotificationId: notificationId,
      },
    });
    return first;
  });
}
// Serialize direct changes and update the existing in-app notice within the hour.
export async function aggregateChange(db, watch, kind, link, now) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Watch" WHERE id = ${watch.id} FOR UPDATE`;
    const w = await tx.watch.findUnique({ where: { id: watch.id } });
    if (!w || w.orgId !== watch.orgId || w.userId !== watch.userId)
      return false;
    const first = !w.lastNotifiedAt || w.lastNotifiedAt <= hourAgo(now);
    // For direct watches burstDocumentIds holds this hour's change kinds.
    const changes = [...(first ? [] : w.burstDocumentIds), kind];
    const kinds = [...new Set(changes)];
    const body = `${changes.length} changes: ${kinds.join(", ")}.`;
    const pref = await tx.notificationPreference.findUnique({
      where: {
        userId_type: { userId: w.userId, type: "watch.document_changed" },
      },
    });
    let notificationId = first ? null : w.burstNotificationId;
    if (pref?.inApp !== false) {
      // Re-surface the grouped notice: unread again and back at the top.
      const updated = notificationId
        ? await tx.notification.updateMany({
            where: { id: notificationId, orgId: w.orgId, userId: w.userId },
            data: { body, link, readAt: null, createdAt: now },
          })
        : { count: 0 };
      if (!updated.count) {
        const notice = await tx.notification.create({
          data: {
            orgId: w.orgId,
            userId: w.userId,
            type: "watch.document_changed",
            title: "Followed document changed",
            body,
            link,
          },
        });
        notificationId = notice.id;
      }
    }
    await tx.watch.update({
      where: { id: w.id },
      data: {
        lastNotifiedAt: first ? now : w.lastNotifiedAt,
        burstDocumentIds: changes,
        burstNotificationId: notificationId,
      },
    });
    return first;
  });
}
