import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { resolveOrgRole } from "@/lib/orgGuard";
import { saveDecisionLesson } from "@/lib/decisionLessons";
import { ReviewError } from "@/lib/decisionReview";

async function save(req, params, { editing }) {
  const session = await getServerSession();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orgId, decisionId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json().catch(() => null)) || {};
  if (editing && typeof body.lessonId !== "string") return NextResponse.json({ error: "lessonId is required" }, { status: 400 });

  try {
    const lesson = await saveDecisionLesson({ orgId, decisionId, lessonId: editing ? body.lessonId : null, user, role, body });
    return NextResponse.json(lesson, { status: editing ? 200 : 201 });
  } catch (error) {
    if (error instanceof ReviewError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Failed to save lesson:", error);
    return NextResponse.json({ error: "Failed to save lesson" }, { status: 500 });
  }
}

// What was learned from a decision: add a lesson (POST) or change one (PATCH, `lessonId` in the body).
export const POST = (req, { params }) => save(req, params, { editing: false });
export const PATCH = (req, { params }) => save(req, params, { editing: true });
