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
  brandPalette, brandingCss, brandingMode, checkBrandColor, checkTextColor, contrastRatio, normalizeScheme,
  sniffLogoType, validBranding, DEFAULT_BRANDING,
} from "../../../src/lib/branding/colors.mjs";
import { suggestBrandSchemes } from "../../../src/lib/branding/suggest.js";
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
  const css = brandingCss({ ...DEFAULT_BRANDING, mode: "custom", primary: "#0a5c36", accent: "#f2a900" });
  assert.match(css, /--primary-600:#0a5c36;/);
  assert.match(css, /--brand-accent:#f2a900;/);
  assert.match(css, /^:root\{.*\}\.dark\{.*\}$/);
  assert.equal(brandingCss({ ...DEFAULT_BRANDING, mode: "custom", primary: "red;}body{display:none" }), "", "invalid values never reach the CSS");
  assert.equal(brandingCss(DEFAULT_BRANDING), "");
  assert.equal(validBranding({ ...DEFAULT_BRANDING, logoKey: "../etc/passwd" }), false);
});

test("logo type comes from the bytes: PNG and JPG only, SVG refused", () => {
  assert.equal(sniffLogoType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(sniffLogoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffLogoType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null);
  assert.equal(sniffLogoType(new TextEncoder().encode("GIF89a")), null);
});

test("modes: default shows the KMS look but keeps the saved values; legacy values count as custom", () => {
  const saved = { ...DEFAULT_BRANDING, mode: "default", primary: "#0a5c36", text: "#1f2937", logoKey: "branding/o1/logo", logoVersion: "x" };
  assert.equal(validBranding(saved), true);
  assert.equal(brandingCss(saved), "", "default mode applies nothing");
  assert.match(brandingCss({ ...saved, mode: "custom" }), /--primary-600:#0a5c36/);
  assert.equal(brandingMode({ primary: "#0a5c36", accent: null, logoKey: null, logoVersion: null }), "custom", "saved before modes existed");
  assert.equal(brandingMode({ primary: null, accent: null, logoKey: null, logoVersion: null }), "default");
  assert.equal(validBranding({ ...saved, mode: "dark" }), false);
});

test("text colour: light mode only, checked on white", () => {
  const css = brandingCss({ ...DEFAULT_BRANDING, mode: "custom", text: "#1f2937" });
  assert.match(css, /^html:not\(\.dark\)\{--foreground:#1f2937;/);
  assert.ok(!css.includes(".dark{"), "dark mode keeps its light text");
  assert.equal(checkTextColor("#1f2937").ok, true);
  const light = checkTextColor("#9ca3af");
  assert.equal(light.ok, false);
  assert.ok(contrastRatio(light.suggestion, "#ffffff") >= 4.5);
});

test("AI schemes are cleaned: bad hex dropped, unreadable colours adjusted", () => {
  assert.equal(normalizeScheme({ name: "x", primary: "green", accent: "#f2a900", text: "#111111" }), null);
  const s = normalizeScheme({ name: "Sunny", description: "Bright", primary: "#FFE066", accent: "#f2a900", text: "#BBBBBB" });
  assert.deepEqual(s.adjusted.map((a) => a.field), ["accent", "primary", "text"]);
  assert.ok(contrastRatio(s.primary, "#ffffff") >= 4.5);
  assert.ok(contrastRatio(s.text, "#ffffff") >= 4.5);
  assert.ok(contrastRatio(s.accent, "#ffffff") >= 3, "pale gold accent darkened until visible on white");
  const ok = normalizeScheme({ name: "Forest", primary: "#0a5c36", accent: "#c36f0a", text: "#1f2937" });
  assert.deepEqual(ok.adjusted, []);
  const white = normalizeScheme({ name: "High Contrast", primary: "#0a5c36", accent: "#ffffff", text: "#000000" });
  assert.equal(white.adjusted[0].field, "accent", "a white accent would be invisible on the page");
  assert.ok(contrastRatio(white.accent, "#ffffff") >= 3);
});

test("suggestBrandSchemes sends the logo and returns at most 4 clean schemes", async () => {
  let sent;
  const fake = { chat: { completions: { create: async (req) => {
    sent = req;
    const schemes = [
      { name: "A", primary: "#0a5c36", accent: "#f2a900", text: "#1f2937" },
      { name: "B", primary: "#ffe066", accent: "#0a5c36", text: "#222222" },
      { name: "Broken", primary: "nope", accent: "#000000", text: "#000000" },
      { name: "C", primary: "#1d4ed8", accent: "#60a5fa", text: "#0f172a" },
      { name: "D", primary: "#7c2d12", accent: "#fb923c", text: "#1c1917" },
      { name: "E", primary: "#334155", accent: "#94a3b8", text: "#0f172a" },
    ];
    return { choices: [{ message: { content: JSON.stringify({ schemes }) } }] };
  } } } };
  const out = await suggestBrandSchemes({ openai: fake, imageDataUrl: "data:image/png;base64,AAAA", palette: ["#0a5c36", "not-a-colour"] });
  assert.equal(out.length, 4);
  assert.deepEqual(out.map((x) => x.name), ["A", "B", "C", "D"]);
  assert.equal(sent.model, "gpt-4o-mini");
  assert.equal(sent.messages[1].content[1].image_url.url, "data:image/png;base64,AAAA");
  assert.match(sent.messages[1].content[0].text, /#0a5c36/);
  assert.ok(!sent.messages[1].content[0].text.includes("not-a-colour"));
});

test("scheme from the logo's colours, without AI", async () => {
  const { schemeFromPalette } = await import("../../../src/lib/branding/colors.mjs");
  // Teal background, orange sun (most common first), as measured from a logo.
  const s = schemeFromPalette(["#0e5e6f", "#f28c28", "#0f6070"]);
  assert.equal(s.primary, "#0e5e6f", "most common clear colour becomes primary");
  assert.ok(contrastRatio(s.accent, "#ffffff") >= 3, "orange accent kept visible on white");
  assert.ok(s.accent !== s.primary);
  assert.ok(contrastRatio(s.text, "#ffffff") >= 4.5, "dark text in the logo's hue");
  assert.deepEqual(s.palette, ["#0e5e6f", "#f28c28", "#0f6070"]);
  // One colour only: accent is a lighter shade of it.
  const one = schemeFromPalette(["#7c3aed"]);
  assert.ok(one.accent !== one.primary);
  // A pale-only logo still gives readable colours (adjusted).
  const pale = schemeFromPalette(["#ffe066"]);
  assert.ok(contrastRatio(pale.primary, "#ffffff") >= 4.5);
  assert.ok(pale.adjusted.length > 0);
  assert.equal(schemeFromPalette([]), null);
  assert.equal(schemeFromPalette(["nope"]), null);
});
