import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { resolveOrgRole } from "@/lib/orgGuard";
import { logAudit } from "@/lib/auditLog";
import { AUDIT_EVENTS } from "@/lib/audit/events";
import { reportKnowledgeGap } from "@/lib/answers/knowledgeGap.mjs";

// EKP E10.3: "Report a knowledge gap" on one of the user's own answers.
export async function POST(req, { params }) {
  const session = await getServerSession();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orgId, conversationId, messageId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!role) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const message = await prisma.orgMessage.findFirst({
    where: { id: messageId, conversationId, role: "assistant", conversation: { id: conversationId, orgId, userId: user.id } },
    select: {
      id: true,
      createdAt: true,
      explanation: true,
      searchEvent: { select: { id: true, normalizedQuery: true, resultCount: true, confidence: true } },
    },
  });
  if (!message) return NextResponse.json({ error: "Assistant message not found" }, { status: 404 });

  const asked = await prisma.orgMessage.findFirst({
    where: { conversationId, role: "user", createdAt: { lte: message.createdAt } },
    orderBy: { createdAt: "desc" },
    select: { content: true },
  });

  const { gap, alreadyReported } = await reportKnowledgeGap(prisma, { orgId, message, question: asked?.content });
  if (!alreadyReported) {
    await logAudit({
      orgId,
      actorUserId: user.id,
      action: AUDIT_EVENTS.KNOWLEDGE_GAP_REPORTED,
      entityType: "knowledge_gap",
      entityId: gap.id,
      after: { topic: gap.topic, gapScore: gap.gapScore },
      metadata: { messageId, searchEventId: message.searchEvent?.id || null },
    });
  }
  return NextResponse.json({ reported: true, alreadyReported });
}
