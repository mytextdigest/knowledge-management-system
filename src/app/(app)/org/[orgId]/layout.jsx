import { cache } from "react";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { getOrgSubscription, isSubscriptionActive } from "@/lib/subscription";
import { getOrgOpenAIKey } from "@/utils/key_helper";
import { getSetting } from "@/lib/settings";
import { brandingCss, brandingMode } from "@/lib/branding/colors.mjs";

// One read per request, shared by generateMetadata and the layout.
const loadBranding = cache(async (orgId) => {
  try {
    return await getSetting(orgId, "branding", { fresh: true });
  } catch {
    return null; // never block the app on branding
  }
});

// EKP E1.3 (F1-M2): the org logo as the browser-tab icon.
export async function generateMetadata({ params }) {
  const { orgId } = await params;
  const branding = await loadBranding(orgId);
  if (!branding?.logoKey || brandingMode(branding) !== "custom") return {};
  return { icons: { icon: `/api/org/${orgId}/branding/logo?v=${encodeURIComponent(branding.logoVersion || "1")}` } };
}

export default async function OrgLayout({ children, params }) {
  const { orgId } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/auth/signin");

  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) redirect("/welcome-back");

  const subscription = await getOrgSubscription(orgId);
  if (!isSubscriptionActive(subscription)) {
    if (isSuperAdmin(role)) redirect(`/onboarding/${orgId}/billing`);
    // billing-locked intentionally lives outside this (app)/org/[orgId]
    // tree — it isn't subject to this same layout gate, same pattern as
    // /org/invite/[token] bypassing the personal API-key guard.
    redirect(`/org/${orgId}/billing-locked?reason=subscription`);
  }

  const apiKey = await getOrgOpenAIKey(orgId);
  if (!apiKey) {
    if (isSuperAdmin(role)) redirect(`/onboarding/${orgId}/api-key`);
    redirect(`/org/${orgId}/billing-locked?reason=apikey`);
  }

  // EKP E1.3 / A7 (F1-M2): brand colours as CSS variables, so every
  // primary-* class (buttons, links, active menu items) follows them in light
  // and dark mode. brandingCss only emits validated #rrggbb values.
  const css = brandingCss(await loadBranding(orgId));
  return (
    <>
      {css ? <style id="org-branding" dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {children}
    </>
  );
}
