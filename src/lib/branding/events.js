// Browser event the Branding settings fire after any branding change, so
// parts of the page that show the logo (the sidebar) reload it at once.
export const BRANDING_CHANGED_EVENT = "kms:branding-changed";

export function notifyBrandingChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(BRANDING_CHANGED_EVENT));
}
