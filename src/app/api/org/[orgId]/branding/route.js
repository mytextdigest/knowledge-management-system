import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { getSetting, setSetting } from "@/lib/settings";
import { checkBrandColor, isHex } from "@/lib/branding/colors.mjs";

export const dynamic = "force-dynamic";

async function authorize(params) {
  const session = await getServerSession();
  if (!session?.user?.email) return { error: "Unauthorized", status: 401 };
  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) return { error: "Forbidden", status: 403 };
  return { orgId, user, role };
}

function publicBranding(orgId, b) {
  return {
    primary: b.primary,
    accent: b.accent,
    logoUrl: b.logoKey ? `/api/org/${orgId}/branding/logo?v=${encodeURIComponent(b.logoVersion || "1")}` : null,
    checks: { primary: b.primary ? checkBrandColor(b.primary) : null, accent: b.accent ? checkBrandColor(b.accent) : null },
  };
}

// Any member: the org's colours and logo URL (sidebar, landing page).
export async function GET(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = await getSetting(auth.orgId, "branding", { fresh: true });
  return NextResponse.json({ ...publicBranding(auth.orgId, b), editable: isSuperAdmin(auth.role) });
}

// PATCH { primary, accent }: hex (#rrggbb) or null for the default (super admin).
// A colour that fails WCAG AA is still saved; the response carries the
// warning and a suggested shade, which the settings tab shows.
export async function PATCH(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!isSuperAdmin(auth.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const current = await getSetting(auth.orgId, "branding", { fresh: true });
  const next = { ...current };
  for (const key of ["primary", "accent"]) {
    if (!Object.hasOwn(body || {}, key)) continue;
    const value = body[key];
    if (value !== null && !isHex(value)) return NextResponse.json({ error: `${key === "primary" ? "Primary" : "Accent"} colour must look like #1d4ed8` }, { status: 422 });
    next[key] = value ? value.toLowerCase() : null;
  }
  const saved = await setSetting({ orgId: auth.orgId, key: "branding", value: next, actorUserId: auth.user.id });
  return NextResponse.json({ ...publicBranding(auth.orgId, saved), editable: true });
}
