import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { resolveOrgRole } from "@/lib/orgGuard";
import { isFeedbackReason } from "@/lib/answers/confidence.mjs";

const ALLOWED_FEEDBACK = new Set(["up", "down"]);

export async function PATCH(req, { params }) {
  const session = await getServerSession();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, conversationId, messageId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!role) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const feedback = body.feedback === null ? null : String(body.feedback || "").toLowerCase();
  if (feedback !== null && !ALLOWED_FEEDBACK.has(feedback)) {
    return NextResponse.json({ error: "Feedback must be up, down, or null" }, { status: 400 });
  }
  // E10.4: an optional reason for Not helpful (wrong, incomplete, outdated, not_relevant).
  const reason = body.reason === undefined || body.reason === null ? null : String(body.reason);
  if (reason !== null && (feedback !== "down" || !isFeedbackReason(reason))) {
    return NextResponse.json({ error: "Reason must be wrong, incomplete, outdated or not_relevant, with Not helpful" }, { status: 400 });
  }

  const message = await prisma.orgMessage.findFirst({
    where: {
      id: messageId,
      conversationId,
      role: "assistant",
      conversation: { id: conversationId, orgId, userId: user.id },
    },
    select: { id: true, explanation: true },
  });

  if (!message) {
    return NextResponse.json({ error: "Assistant message not found" }, { status: 404 });
  }

  // The reason is kept on the explanation, so OrgMessage.feedback stays "up" /
  // "down" for the ranking code that reads it (hybridSearch, recommendations).
  const explanation = message.explanation && typeof message.explanation === "object" ? { ...message.explanation } : {};
  if (reason) explanation.feedbackReason = reason;
  else delete explanation.feedbackReason;
  const keepExplanation = Object.keys(explanation).length > 0;

  const updated = await prisma.orgMessage.update({
    where: { id: messageId },
    data: { feedback, explanation: keepExplanation ? explanation : message.explanation === null ? undefined : Prisma.DbNull },
    select: { id: true, feedback: true, explanation: true },
  });

  return NextResponse.json({ id: updated.id, feedback: updated.feedback, reason: updated.explanation?.feedbackReason || null });
}
