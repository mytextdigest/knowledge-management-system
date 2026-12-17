import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { getSetting, setSetting } from "@/lib/settings";
import { brandingMode, checkBrandColor, checkTextColor, isHex } from "@/lib/branding/colors.mjs";

export const dynamic = "force-dynamic";

async function authorize(params) {
  const session = await getServerSession();
  if (!session?.user?.email) return { error: "Unauthorized", status: 401 };
  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) return { error: "Forbidden", status: 403 };
  return { orgId, user, role };
}

// mode "default" shows the KMS look: logoUrl is null, but the saved custom
// values (savedLogoUrl, primary, accent, text) are returned for the editor.
function publicBranding(orgId, b) {
  const mode = brandingMode(b);
  const savedLogoUrl = b.logoKey ? `/api/org/${orgId}/branding/logo?v=${encodeURIComponent(b.logoVersion || "1")}` : null;
  return {
    mode,
    primary: b.primary ?? null,
    accent: b.accent ?? null,
    text: b.text ?? null,
    savedLogoUrl,
    logoUrl: mode === "custom" ? savedLogoUrl : null,
    checks: {
      primary: b.primary ? checkBrandColor(b.primary) : null,
      accent: b.accent ? checkBrandColor(b.accent) : null,
      text: b.text ? checkTextColor(b.text) : null,
    },
  };
}

// Any member: the org's colours and logo URL (sidebar, landing page).
export async function GET(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = await getSetting(auth.orgId, "branding", { fresh: true });
  return NextResponse.json({ ...publicBranding(auth.orgId, b), editable: isSuperAdmin(auth.role) });
}

// PATCH { mode?, primary?, accent?, text? }: mode "default" | "custom";
// colours as #rrggbb or null for the built-in value (super admin). Saving a
// colour without a mode switches to custom.
// A colour that fails WCAG AA is still saved; the response carries the
// warning and a suggested shade, which the settings tab shows.
export async function PATCH(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!isSuperAdmin(auth.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const current = await getSetting(auth.orgId, "branding", { fresh: true });
  const next = { ...current, mode: brandingMode(current) };
  const names = { primary: "Primary", accent: "Accent", text: "Text" };
  let colourChanged = false;
  for (const key of ["primary", "accent", "text"]) {
    if (!Object.hasOwn(body || {}, key)) continue;
    const value = body[key];
    if (value !== null && !isHex(value)) return NextResponse.json({ error: `${names[key]} colour must look like #1d4ed8` }, { status: 422 });
    next[key] = value ? value.toLowerCase() : null;
    colourChanged = true;
  }
  if (Object.hasOwn(body || {}, "mode")) {
    if (!["default", "custom"].includes(body.mode)) return NextResponse.json({ error: "mode must be default or custom" }, { status: 422 });
    next.mode = body.mode;
  } else if (colourChanged) {
    next.mode = "custom";
  }
  const saved = await setSetting({ orgId: auth.orgId, key: "branding", value: next, actorUserId: auth.user.id });
  return NextResponse.json({ ...publicBranding(auth.orgId, saved), editable: true });
}
