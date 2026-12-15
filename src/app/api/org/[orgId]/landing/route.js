import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { getSetting, setSetting } from "@/lib/settings";
import { landingConfigProblem, normalizeLandingConfig } from "@/lib/landing/config.mjs";
import { describeFeatured, resolveLanding, searchFeaturable } from "@/lib/landing/resolve";

export const dynamic = "force-dynamic";

async function authorize(params) {
  const session = await getServerSession();
  if (!session?.user?.email) return { error: "Unauthorized", status: 401 };
  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) return { error: "Forbidden", status: 403 };
  return { orgId, user, role };
}

const fail = (auth) => NextResponse.json({ error: auth.error }, { status: auth.status });

// GET            the landing page as the signed-in user sees it (E1.1, E1.4)
// GET ?edit=1    saved config + labels for Org Settings (super admin edits, dept admin reads)
// GET ?pick=q    featured-item picker (super admin)
export async function GET(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return fail(auth);
  const { orgId, user, role } = auth;
  const sp = new URL(req.url).searchParams;

  if (sp.has("pick")) {
    if (!isSuperAdmin(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ items: await searchFeaturable({ orgId, userId: user.id, q: sp.get("pick") }) });
  }

  const config = normalizeLandingConfig(await getSetting(orgId, "landing.config", { fresh: true }));

  if (sp.get("edit") === "1") {
    if (!["super_admin", "dept_admin"].includes(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const labels = await describeFeatured({ orgId, items: config.featured });
    return NextResponse.json({ config, labels, editable: isSuperAdmin(role) });
  }

  return NextResponse.json(await resolveLanding({ orgId, userId: user.id, role, config }));
}

function invalid(config) {
  const problem = landingConfigProblem(config);
  return problem ? NextResponse.json({ error: problem }, { status: 422 }) : null;
}

// POST { config, previewAsUserId }: preview an unsaved config as a member (super admin).
export async function POST(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return fail(auth);
  if (!isSuperAdmin(auth.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const bad = invalid(body?.config);
  if (bad) return bad;

  let viewer = { userId: auth.user.id, role: auth.role };
  if (body.previewAsUserId) {
    const member = await prisma.organizationMember.findUnique({
      where: { orgId_userId: { orgId: auth.orgId, userId: String(body.previewAsUserId) } },
      select: { userId: true, role: true },
    });
    if (!member) return NextResponse.json({ error: "That person is not a member of this organization" }, { status: 404 });
    viewer = member;
  }
  return NextResponse.json(await resolveLanding({ orgId: auth.orgId, userId: viewer.userId, role: viewer.role, config: body.config }));
}

// PUT { config }: save (super admin). Audited as config.changed by setSetting.
export async function PUT(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return fail(auth);
  if (!isSuperAdmin(auth.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const bad = invalid(body?.config);
  if (bad) return bad;
  const saved = await setSetting({ orgId: auth.orgId, key: "landing.config", value: body.config, actorUserId: auth.user.id });
  const labels = await describeFeatured({ orgId: auth.orgId, items: saved.featured });
  return NextResponse.json({ config: normalizeLandingConfig(saved), labels });
}
