import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { resolveOrgRole } from "@/lib/orgGuard";
import { startReview, upcomingReviews } from "@/lib/governance/upcomingReviews";

const fail = (error, status) => NextResponse.json({ error }, { status });
const validId = (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id);

async function member(params) {
  const { orgId } = await params;
  const session = await getServerSession();
  if (!session?.user?.email) return { error: fail("Unauthorized", 401) };
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  return user && role ? { orgId, user, role } : { error: fail("Forbidden", 403) };
}

// mine=1: only reviews assigned to the caller (the "My tasks" inbox);
// upcoming=1 adds those due in the next 30 days that have no record yet.
// documentId narrows to one document.
export async function GET(req, { params }) {
  const { error, orgId, user, role } = await member(params);
  if (error) return error;
  const search = new URL(req.url).searchParams;
  const status = search.get("status") || "pending";
  const mine = search.get("mine") === "1";
  const documentId = search.get("documentId");
  if (documentId && !validId(documentId)) return fail("Invalid document", 400);
  if (!["pending", "valid", "update", "retire", "completed", "all"].includes(status)) return fail("Invalid status", 400);
  const admin = role === "super_admin" || role === "dept_admin";
  const where = {
    orgId,
    ...(!admin || mine ? { reviewerId: user.id } : {}),
    ...(documentId ? { documentId } : {}),
    ...(status === "completed" ? { status: { not: "pending" } } : status !== "all" ? { status } : {}),
  };
  const [items, total, upcoming] = await Promise.all([
    prisma.reviewRecord.findMany({
      where,
      select: {
        id: true, status: true, dueAt: true, escalatedAt: true, completedAt: true, documentId: true, reviewerId: true, note: true,
        policy: { select: { name: true, intervalDays: true } },
        document: { select: { id: true, filename: true, contentType: true, lifecycle: true, lifecycleSuggestion: true, lifecycleSuggestionReason: true, deletedAt: true } },
      },
      orderBy: status === "completed" ? { completedAt: { sort: "desc", nulls: "last" } } : { dueAt: "asc" },
      take: 100,
    }),
    prisma.reviewRecord.count({ where }),
    search.get("upcoming") === "1" ? upcomingReviews({ orgId, userId: user.id }) : undefined,
  ]);
  return NextResponse.json({ items, total, upcoming });
}

// Start a coming review before its due date: { documentId }.
export async function POST(req, { params }) {
  const { error, orgId, user } = await member(params);
  if (error) return error;
  const body = await req.json().catch(() => null);
  if (!validId(body?.documentId)) return fail("Invalid document", 400);
  try {
    const record = await startReview({ orgId, userId: user.id, documentId: body.documentId });
    return record ? NextResponse.json(record, { status: 201 }) : fail("There is no review of this document for you to do", 409);
  } catch (e) {
    if (e.code === "P2034") return fail("Concurrent review; retry", 409);
    console.error("Starting a review failed", e);
    return fail("Unable to start the review", 500);
  }
}
