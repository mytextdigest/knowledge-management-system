import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { findReviewableDocuments } from "@/lib/decisionIntelligence";

// "Log decision": the documents this person may log a decision from.
export async function GET(req, { params }) {
  const session = await getServerSession();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const superAdmin = isSuperAdmin(role);
  if (!superAdmin && role !== "dept_admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const query = new URL(req.url).searchParams.get("q") || "";
  try {
    return NextResponse.json({ documents: await findReviewableDocuments({ orgId, userId: user.id, isSuperAdmin: superAdmin, query }) });
  } catch (error) {
    console.error("Failed to list documents for a decision:", error);
    return NextResponse.json({ error: "Failed to load documents" }, { status: 500 });
  }
}
