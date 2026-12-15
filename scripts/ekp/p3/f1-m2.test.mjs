// EKP F1-M2 (E1): landing page config validation, permission filtering of
// featured items, and branding colours. No database: resolveFeaturedItems is
// pure and gets its lookups from the caller.
//
//   npm run ekp:p3:test
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_LANDING_CONFIG, LANDING_LIMITS, activeAnnouncements, isHttpUrl, landingConfigProblem,
  normalizeLandingConfig, validLandingConfig,
} from "../../../src/lib/landing/config.mjs";
import {
  brandPalette, brandingCss, checkBrandColor, contrastRatio, sniffLogoType, validBranding, DEFAULT_BRANDING,
} from "../../../src/lib/branding/colors.mjs";
import { SETTINGS_REGISTRY, validateSetting } from "../../../src/lib/settings/registry.mjs";
import { resolveFeaturedItems } from "../../../src/lib/landing/resolve.js";

const cfg = (patch = {}) => ({ ...structuredClone(DEFAULT_LANDING_CONFIG), ...patch });

test("defaults are valid and registered as F5 settings", () => {
  assert.equal(validLandingConfig(DEFAULT_LANDING_CONFIG), true);
  assert.equal(validBranding(DEFAULT_BRANDING), true);
  assert.deepEqual(validateSetting("landing.config", DEFAULT_LANDING_CONFIG), DEFAULT_LANDING_CONFIG);
  assert.equal(SETTINGS_REGISTRY["landing.config"].ownTab, true);
  assert.equal(SETTINGS_REGISTRY.branding.ownTab, true);
});

test("quick links and featured links must be http(s)", () => {
  assert.equal(isHttpUrl("https://nypa.gov/x"), true);
  assert.equal(isHttpUrl("javascript:alert(1)"), false);
  assert.equal(isHttpUrl("ftp://x"), false);
  assert.equal(isHttpUrl("not a url"), false);
  const bad = cfg({ quickLinks: [{ label: "Safety", url: "javascript:alert(1)", icon: "shield" }] });
  assert.equal(validLandingConfig(bad), false);
  assert.match(landingConfigProblem(bad), /Quick link 1/);
  const badFeatured = cfg({ featured: [{ type: "link", label: "x", url: "data:text/html,hi" }] });
  assert.equal(validLandingConfig(badFeatured), false);
  assert.equal(validLandingConfig(cfg({ quickLinks: [{ label: "Safety", url: "https://x.org", icon: "shield" }] })), true);
  assert.equal(validLandingConfig(cfg({ quickLinks: [{ label: "Safety", url: "https://x.org", icon: "rocket" }] })), false, "icon from the fixed set only");
});

test("limits: title required, welcome 2,000, 12 featured, 12 links, 5 announcements", () => {
  assert.match(landingConfigProblem(cfg({ title: "  " })), /title is required/);
  assert.equal(validLandingConfig(cfg({ welcome: "x".repeat(LANDING_LIMITS.welcome) })), true);
  assert.match(landingConfigProblem(cfg({ welcome: "x".repeat(LANDING_LIMITS.welcome + 1) })), /welcome text/);
  const docs = (n) => Array.from({ length: n }, (_, i) => ({ type: "document", id: `d${i}` }));
  assert.equal(validLandingConfig(cfg({ featured: docs(12) })), true);
  assert.equal(validLandingConfig(cfg({ featured: docs(13) })), false);
  const links = (n) => Array.from({ length: n }, (_, i) => ({ label: `L${i}`, url: "https://x.org", icon: "link" }));
  assert.equal(validLandingConfig(cfg({ quickLinks: links(13) })), false);
  const anns = (n) => Array.from({ length: n }, (_, i) => ({ title: `A${i}` }));
  assert.equal(validLandingConfig(cfg({ announcements: anns(5) })), true);
  assert.equal(validLandingConfig(cfg({ announcements: anns(6) })), false);
  assert.equal(validLandingConfig(cfg({ announcements: [{ title: "A", endDate: "2026-13-40" }] })), false);
  assert.equal(validLandingConfig(cfg({ featured: [{ type: "folder", id: "x" }] })), false);
});

test("widgets: known ids, no duplicates; an older config gains new widgets switched off", () => {
  assert.equal(validLandingConfig(cfg({ widgets: [{ id: "search", enabled: true }, { id: "search", enabled: false }] })), false);
  assert.equal(validLandingConfig(cfg({ widgets: [{ id: "weather", enabled: true }] })), false);
  const old = cfg({ widgets: [{ id: "search", enabled: true }] });
  const normalized = normalizeLandingConfig(old);
  assert.equal(normalized.widgets[0].id, "search");
  assert.ok(normalized.widgets.some((w) => w.id === "tasks" && w.enabled === false));
  assert.deepEqual(normalizeLandingConfig({ junk: true }).title, DEFAULT_LANDING_CONFIG.title, "invalid saved value falls back to the default");
});

test("announcements hide after their end date (inclusive)", () => {
  const list = [{ title: "Old", endDate: "2026-12-01" }, { title: "Today", endDate: "2026-12-15" }, { title: "Open" }];
  assert.deepEqual(activeAnnouncements(list, "2026-12-15").map((a) => a.title), ["Today", "Open"]);
});

test("E1.4: featured items the viewer can't open are left out, with no title", () => {
  const documents = new Map([
    ["eng", { id: "eng", filename: "Engineering SOP.pdf", supersededById: null }],
    ["fin", { id: "fin", filename: "Finance budget FY27.xlsx", supersededById: null }],
    ["old", { id: "old", filename: "Lockout v1.pdf", supersededById: "new" }],
    ["new", { id: "new", filename: "Lockout v2.pdf", supersededById: null }],
  ]);
  const items = [
    { type: "document", id: "eng", caption: "Start here" },
    { type: "document", id: "fin" },
    { type: "document", id: "old" },
    { type: "document", id: "gone" },
    { type: "topic", id: "t1" },
    { type: "topic", id: "t-hidden" },
    { type: "term", id: "term1" },
    { type: "term", id: "term-deprecated" },
    { type: "link", label: "Safety portal", url: "https://x.org" },
  ];
  const out = resolveFeaturedItems(items, {
    orgId: "o1",
    documents,
    accessibleDocIds: new Set(["eng", "new"]),
    topics: new Map([["t1", { id: "t1", name: "Grounding" }]]),
    terms: new Map([["term1", { id: "term1", label: "Tree Pruning" }]]),
  });
  assert.deepEqual(out.map((i) => i.label), ["Engineering SOP.pdf", "Lockout v2.pdf", "Grounding", "Tree Pruning", "Safety portal"]);
  assert.equal(JSON.stringify(out).includes("Finance"), false, "no trace of the inaccessible document");
  assert.equal(out[0].caption, "Start here");
  assert.equal(out[1].replaced, true, "superseded document replaced by its successor");
  assert.equal(out[1].href, "/document?id=new");
  assert.equal(out[2].href, "/org/o1/search?q=Grounding");
  assert.equal(out[4].external, true);
});

test("superseded featured document is hidden when the viewer can't open its successor", () => {
  const documents = new Map([
    ["old", { id: "old", filename: "v1", supersededById: "new" }],
    ["new", { id: "new", filename: "v2", supersededById: null }],
  ]);
  const out = resolveFeaturedItems([{ type: "document", id: "old" }], { orgId: "o", documents, accessibleDocIds: new Set(["old"]), topics: new Map(), terms: new Map() });
  assert.deepEqual(out, []);
});

test("the same document featured twice (directly and via an old version) shows once", () => {
  const documents = new Map([
    ["old", { id: "old", filename: "v1", supersededById: "new" }],
    ["new", { id: "new", filename: "v2", supersededById: null }],
  ]);
  const out = resolveFeaturedItems([{ type: "document", id: "new" }, { type: "document", id: "old" }], { orgId: "o", documents, accessibleDocIds: new Set(["new"]), topics: new Map(), terms: new Map() });
  assert.equal(out.length, 1);
});

test("WCAG contrast and suggested shade", () => {
  assert.equal(Math.round(contrastRatio("#ffffff", "#000000")), 21);
  const blue = checkBrandColor("#1d4ed8");
  assert.equal(blue.checks.find((c) => c.id === "white-text").pass, true);
  const yellow = checkBrandColor("#ffe066");
  assert.equal(yellow.ok, false);
  assert.ok(yellow.suggestion, "a failing colour gets a suggestion");
  assert.ok(contrastRatio(yellow.suggestion, "#ffffff") >= 4.5, "the suggestion passes with white text");
  assert.equal(checkBrandColor("blue").ok, false);
});

test("palette and CSS only from validated hex values", () => {
  const p = brandPalette("#0A5C36");
  assert.equal(p[600], "#0a5c36");
  assert.equal(Object.keys(p).length, 10);
  const css = brandingCss({ ...DEFAULT_BRANDING, primary: "#0a5c36", accent: "#f2a900" });
  assert.match(css, /--primary-600:#0a5c36;/);
  assert.match(css, /--brand-accent:#f2a900;/);
  assert.match(css, /^:root\{.*\}\.dark\{.*\}$/);
  assert.equal(brandingCss({ ...DEFAULT_BRANDING, primary: "red;}body{display:none" }), "", "invalid values never reach the CSS");
  assert.equal(brandingCss(DEFAULT_BRANDING), "");
  assert.equal(validBranding({ ...DEFAULT_BRANDING, logoKey: "../etc/passwd" }), false);
});

test("logo type comes from the bytes: PNG and JPG only, SVG refused", () => {
  assert.equal(sniffLogoType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(sniffLogoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffLogoType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null);
  assert.equal(sniffLogoType(new TextEncoder().encode("GIF89a")), null);
});
