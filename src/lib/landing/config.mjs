// EKP E1 (F1-M2): landing page configuration, stored in the F5 setting
// `landing.config`. Pure and framework-independent, so the settings registry
// (also loaded by the worker) and the tests can import it.

export const LANDING_WIDGETS = Object.freeze([
  { id: "search", label: "Search box" },
  { id: "recommendations", label: "Recommendations" },
  { id: "trending", label: "Trending topics" },
  { id: "recent", label: "Recently published" },
  { id: "announcements", label: "Announcements" },
  { id: "tasks", label: "My Tasks" },
  { id: "myHome", label: "My Feed" },
]);

export const QUICK_LINK_ICONS = Object.freeze([
  "link",
  "book",
  "file",
  "folder",
  "calendar",
  "users",
  "shield",
  "help",
  "chart",
  "mail",
  "wrench",
  "zap",
]);

export const FEATURED_TYPES = Object.freeze([
  "document",
  "topic",
  "term",
  "link",
]);

export const LANDING_LIMITS = Object.freeze({
  title: 120,
  welcome: 2000,
  featured: 12,
  caption: 200,
  quickLinks: 12,
  label: 80,
  url: 2048,
  announcements: 5,
  announcementTitle: 120,
  announcementText: 1000,
});

export const DEFAULT_LANDING_CONFIG = Object.freeze({
  title: "Welcome",
  welcome: "",
  featured: [],
  quickLinks: [],
  announcements: [],
  widgets: [
    { id: "search", enabled: true },
    { id: "recent", enabled: true },
    { id: "trending", enabled: true },
    { id: "recommendations", enabled: false },
    { id: "announcements", enabled: true },
    { id: "tasks", enabled: true },
    { id: "myHome", enabled: true },
  ],
});

const isObject = (x) =>
  x !== null && typeof x === "object" && !Array.isArray(x);
const str = (x, max, { required = false } = {}) =>
  typeof x === "string" &&
  x.length <= max &&
  (!required || x.trim().length > 0);
const optStr = (x, max) => x === undefined || x === null || str(x, max);

export function isHttpUrl(value) {
  if (typeof value !== "string" || value.length > LANDING_LIMITS.url)
    return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function validDate(x) {
  return (
    typeof x === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    !Number.isNaN(Date.parse(`${x}T00:00:00Z`))
  );
}

function validFeatured(item) {
  if (!isObject(item) || !FEATURED_TYPES.includes(item.type)) return false;
  if (!optStr(item.caption, LANDING_LIMITS.caption)) return false;
  if (item.type === "link")
    return (
      str(item.label, LANDING_LIMITS.label, { required: true }) &&
      isHttpUrl(item.url)
    );
  return (
    typeof item.id === "string" && item.id.length > 0 && item.id.length <= 64
  );
}

function validQuickLink(link) {
  return (
    isObject(link) &&
    str(link.label, LANDING_LIMITS.label, { required: true }) &&
    isHttpUrl(link.url) &&
    QUICK_LINK_ICONS.includes(link.icon)
  );
}

function validAnnouncement(a) {
  return (
    isObject(a) &&
    str(a.title, LANDING_LIMITS.announcementTitle, { required: true }) &&
    optStr(a.text, LANDING_LIMITS.announcementText) &&
    (a.endDate === undefined || a.endDate === null || validDate(a.endDate))
  );
}

function validWidgets(widgets) {
  if (!Array.isArray(widgets)) return false;
  const known = new Set(LANDING_WIDGETS.map((w) => w.id));
  const seen = new Set();
  for (const w of widgets) {
    if (
      !isObject(w) ||
      !known.has(w.id) ||
      seen.has(w.id) ||
      typeof w.enabled !== "boolean"
    )
      return false;
    seen.add(w.id);
  }
  return true;
}

export function validLandingConfig(x) {
  return (
    isObject(x) &&
    str(x.title, LANDING_LIMITS.title, { required: true }) &&
    str(x.welcome, LANDING_LIMITS.welcome) &&
    Array.isArray(x.featured) &&
    x.featured.length <= LANDING_LIMITS.featured &&
    x.featured.every(validFeatured) &&
    Array.isArray(x.quickLinks) &&
    x.quickLinks.length <= LANDING_LIMITS.quickLinks &&
    x.quickLinks.every(validQuickLink) &&
    Array.isArray(x.announcements) &&
    x.announcements.length <= LANDING_LIMITS.announcements &&
    x.announcements.every(validAnnouncement) &&
    validWidgets(x.widgets)
  );
}

// The first reason a config is invalid, in words an admin can act on.
export function landingConfigProblem(x) {
  if (!isObject(x)) return "The landing page settings are not an object.";
  if (!str(x.title, LANDING_LIMITS.title, { required: true }))
    return `The title is required (up to ${LANDING_LIMITS.title} characters).`;
  if (!str(x.welcome, LANDING_LIMITS.welcome))
    return `The welcome text can be up to ${LANDING_LIMITS.welcome} characters.`;
  if (!Array.isArray(x.featured) || x.featured.length > LANDING_LIMITS.featured)
    return `Up to ${LANDING_LIMITS.featured} featured items.`;
  const badFeatured = x.featured.findIndex((i) => !validFeatured(i));
  if (badFeatured >= 0)
    return `Featured item ${badFeatured + 1}: a link needs a label and an http(s) URL; captions are up to ${LANDING_LIMITS.caption} characters.`;
  if (
    !Array.isArray(x.quickLinks) ||
    x.quickLinks.length > LANDING_LIMITS.quickLinks
  )
    return `Up to ${LANDING_LIMITS.quickLinks} quick links.`;
  const badLink = x.quickLinks.findIndex((l) => !validQuickLink(l));
  if (badLink >= 0)
    return `Quick link ${badLink + 1}: needs a label, an icon and a URL starting with http:// or https://.`;
  if (
    !Array.isArray(x.announcements) ||
    x.announcements.length > LANDING_LIMITS.announcements
  )
    return `Up to ${LANDING_LIMITS.announcements} announcements.`;
  const badAnn = x.announcements.findIndex((a) => !validAnnouncement(a));
  if (badAnn >= 0)
    return `Announcement ${badAnn + 1}: needs a title; the end date must be a valid date.`;
  if (!validWidgets(x.widgets)) return "The widget list is not valid.";
  return null;
}

// Fill in widgets added since the config was saved (switched off, at the end),
// so an older saved config still lists every widget.
export function normalizeLandingConfig(config) {
  const base = validLandingConfig(config) ? config : DEFAULT_LANDING_CONFIG;
  const widgets = [...base.widgets];
  for (const w of LANDING_WIDGETS)
    if (!widgets.some((x) => x.id === w.id))
      widgets.push({ id: w.id, enabled: false });
  return { ...base, widgets };
}

// Announcements still running on `today` (YYYY-MM-DD, the end date inclusive).
export function activeAnnouncements(
  announcements,
  today = new Date().toISOString().slice(0, 10),
) {
  return (announcements || []).filter((a) => !a.endDate || a.endDate >= today);
}
