// Lessons recorded against a decision. Same rules as the department and
// project lesson routes: anyone who may contribute to the decision's
// department can write one, only a reviewer can publish it (lessonAccess.js).
import { prisma } from "@/lib/prisma";
import { canContributeToDepartment, isSuperAdmin } from "@/lib/orgGuard";
import { canAccessDecisionDocument } from "@/lib/decisionAccess";
import { effectiveDepartmentId, loadDecisionForReview, ReviewError } from "@/lib/decisionReview";
import { canEditLesson, canManageLesson } from "@/lib/lessonAccess";

const MAX_LENGTHS = { topic: 200, whatHappened: 4000, whatWorked: 4000, whatDidntWork: 4000, recommendation: 4000 };

/** The lesson's text fields present in a request, trimmed; empty ones become null. */
export function readLessonFields(body) {
  const data = {};
  for (const [field, max] of Object.entries(MAX_LENGTHS)) {
    if (body[field] === undefined) continue;
    data[field] = String(body[field] ?? "").trim().slice(0, max) || null;
  }
  return data;
}

export async function saveDecisionLesson({ orgId, decisionId, lessonId = null, user, role, body }) {
  const decision = await loadDecisionForReview(decisionId, orgId);
  const document = decision?.document;
  if (!decision || !(await canAccessDecisionDocument({ document, userId: user.id, isSuperAdmin: isSuperAdmin(role) })))
    throw new ReviewError(404, "Not found");
  // Not a decision (yet), and only its reviewers know it exists.
  if (decision.status === "pending" || decision.status === "rejected") throw new ReviewError(404, "Not found");

  const existing = lessonId ? decision.lessons.find((l) => l.id === lessonId) : null;
  if (lessonId && !existing) throw new ReviewError(404, "Not found");

  const departmentId = effectiveDepartmentId(document);
  const who = { userId: user.id, role, projectOwnerId: document.project?.userId || null };
  const allowed = existing
    ? await canEditLesson({ lesson: existing, ...who })
    : await canContributeToDepartment(role, departmentId, user.id);
  if (!allowed) throw new ReviewError(403, existing ? "You can't change this lesson" : "Only members of this decision's department can add a lesson");

  const data = readLessonFields(body);
  if (existing ? data.whatHappened === null : !data.whatHappened) throw new ReviewError(400, "Describe what happened");

  if (body.status !== undefined) {
    if (!["draft", "published"].includes(body.status)) throw new ReviewError(400, "Invalid status");
    if (body.status === "published" && existing?.status !== "published" && !(await canManageLesson({ lesson: existing || { departmentId }, ...who })))
      throw new ReviewError(403, "Only a department admin or the project owner can publish a lesson");
    data.status = body.status;
  }

  const lesson = existing
    ? await prisma.lesson.update({ where: { id: existing.id }, data })
    : await prisma.lesson.create({
        data: { ...data, orgId, decisionId, departmentId, projectId: document.projectId || null, authorUserId: user.id, source: "manual", status: data.status || "draft" },
      });
  return { id: lesson.id, status: lesson.status };
}
