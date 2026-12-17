// EKP E1.3 / RFP A7 (F1-M2): org branding colours. Pure, so the settings
// registry, the org layout (server) and the tests share one copy.

// mode "default": the built-in KMS look (blue, KMS logo, standard text).
// mode "custom": the saved logo and colours below. Switching to default keeps
// them, so an admin can switch back.
export const BRANDING_MODES = Object.freeze(["default", "custom"]);

export const DEFAULT_BRANDING = Object.freeze({
  mode: "default",
  primary: null, // null = the built-in blue
  accent: null,
  text: null, // headings and body text in light mode; null = built-in
  logoKey: null,
  logoVersion: null,
});

export const LOGO_MAX_BYTES = 1024 * 1024;
export const LOGO_TYPES = Object.freeze({ "image/png": "png", "image/jpeg": "jpg" });

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (x) => typeof x === "string" && HEX.test(x);

const optHex = (x) => x === undefined || x === null || isHex(x);

export function validBranding(x) {
  return x !== null && typeof x === "object" && !Array.isArray(x)
    && (x.mode === undefined || BRANDING_MODES.includes(x.mode))
    && optHex(x.primary) && optHex(x.accent) && optHex(x.text)
    && (x.logoKey === undefined || x.logoKey === null || (typeof x.logoKey === "string" && x.logoKey.startsWith("branding/")))
    && (x.logoVersion === undefined || x.logoVersion === null || (typeof x.logoVersion === "string" && x.logoVersion.length <= 40));
}

// Values saved before modes existed have no mode: custom if anything was set.
export function brandingMode(b) {
  if (!b) return "default";
  if (b.mode) return b.mode;
  return b.primary || b.accent || b.text || b.logoKey ? "custom" : "default";
}

function toRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}
function mix(hex, target, amount) {
  const a = toRgb(hex);
  const b = toRgb(target);
  return toHex(a.map((v, i) => v + (b[i] - v) * amount));
}

// WCAG 2.x relative luminance and contrast ratio.
export function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const AA_NORMAL_TEXT = 4.5;
export const AA_NON_TEXT = 3; // WCAG 1.4.11: stripes, badges, icons
const WHITE = "#ffffff";
const DARK = "#0a0f1c"; // globals.css .dark --background

// The closest shade (darkening, then lightening) that passes AA against `against`.
function closestPassing(hex, against, min = AA_NORMAL_TEXT) {
  for (let i = 1; i <= 20; i += 1) {
    const darker = mix(hex, "#000000", i * 0.05);
    if (contrastRatio(darker, against) >= min) return darker;
    const lighter = mix(hex, "#ffffff", i * 0.05);
    if (contrastRatio(lighter, against) >= min) return lighter;
  }
  return against === WHITE ? "#000000" : "#ffffff";
}

/**
 * Checks a brand colour the way the app uses it: white text on a button
 * (light and dark mode), and the colour as link/text on a white page and on
 * the dark background. Returns { ok, checks, suggestion }.
 */
export function checkBrandColor(hex) {
  if (!isHex(hex)) return { ok: false, checks: [], suggestion: null };
  const checks = [
    { id: "white-text", label: "White text on this colour (buttons)", ratio: contrastRatio(hex, WHITE) },
    { id: "on-dark", label: "This colour on the dark-mode background", ratio: contrastRatio(hex, DARK) },
  ].map((c) => ({ ...c, ratio: Math.round(c.ratio * 100) / 100, pass: c.ratio >= AA_NORMAL_TEXT }));
  const buttonOk = checks[0].pass;
  return {
    ok: checks.every((c) => c.pass),
    checks,
    // Buttons matter most: suggest a shade white text can sit on.
    suggestion: buttonOk ? null : closestPassing(hex, WHITE),
  };
}

/** Text colour on the white page (light mode): needs 4.5:1. */
export function checkTextColor(hex) {
  if (!isHex(hex)) return { ok: false, checks: [], suggestion: null };
  const ratio = Math.round(contrastRatio(hex, WHITE) * 100) / 100;
  const pass = ratio >= AA_NORMAL_TEXT;
  return {
    ok: pass,
    checks: [{ id: "on-white", label: "This text on the white page", ratio, pass }],
    suggestion: pass ? null : closestPassing(hex, WHITE),
  };
}

/**
 * Cleans one suggested scheme: valid hex only, and a primary or text colour
 * that fails WCAG AA is replaced by its closest passing shade (listed in
 * `adjusted`). Returns null when the scheme is unusable.
 */
export function normalizeScheme(s) {
  if (!s || typeof s !== "object") return null;
  const hex = (v) => (isHex(v) ? v.toLowerCase() : null);
  let primary = hex(s.primary);
  let text = hex(s.text);
  let accent = hex(s.accent);
  if (!primary || !text || !accent) return null;
  const adjusted = [];
  // The accent is a stripe or badge on the white page: it must be visible.
  if (contrastRatio(accent, WHITE) < AA_NON_TEXT) {
    const to = closestPassing(accent, WHITE, AA_NON_TEXT);
    adjusted.push({ field: "accent", from: accent, to });
    accent = to;
  }
  const p = checkBrandColor(primary);
  if (p.suggestion) { adjusted.push({ field: "primary", from: primary, to: p.suggestion }); primary = p.suggestion; }
  const t = checkTextColor(text);
  if (t.suggestion) { adjusted.push({ field: "text", from: text, to: t.suggestion }); text = t.suggestion; }
  const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  return { name: clip(s.name, 40) || "Suggested scheme", description: clip(s.description, 200), primary, accent, text, adjusted };
}

// A 50–900 palette around the chosen colour (it becomes 600, the shade buttons use).
export function brandPalette(hex) {
  return {
    50: mix(hex, WHITE, 0.92),
    100: mix(hex, WHITE, 0.84),
    200: mix(hex, WHITE, 0.68),
    300: mix(hex, WHITE, 0.5),
    400: mix(hex, WHITE, 0.28),
    500: mix(hex, WHITE, 0.12),
    600: hex.toLowerCase(),
    700: mix(hex, "#000000", 0.15),
    800: mix(hex, "#000000", 0.3),
    900: mix(hex, "#000000", 0.45),
  };
}

// CSS for the org layout. Only hex values validated above reach this string.
export function brandingCss(branding) {
  if (!branding || !validBranding(branding) || brandingMode(branding) === "default") return "";
  const lines = [];
  if (branding.primary) {
    const p = brandPalette(branding.primary);
    for (const [shade, value] of Object.entries(p)) lines.push(`--primary-${shade}:${value};`);
    lines.push(`--primary:${p[600]};`);
  }
  if (branding.accent) lines.push(`--brand-accent:${branding.accent.toLowerCase()};`);
  const text = branding.text ? branding.text.toLowerCase() : null;
  if (!lines.length && !text) return "";
  const body = lines.join("");
  // The same palette in dark mode: globals.css sets --primary there too.
  let css = body ? `:root{${body}}.dark{${body}}` : "";
  // Text colour in light mode only (dark mode keeps light text): the page
  // text and the headings of the main content area (not the sidebar).
  if (text) css += `html:not(.dark){--foreground:${text};--brand-text:${text};}html:not(.dark) main h1,html:not(.dark) main h2,html:not(.dark) main h3,html:not(.dark) main h4{color:${text};}`;
  return css;
}

// The first bytes of a PNG or JPEG. SVG and anything else is refused.
export function sniffLogoType(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

// --- Scheme from the logo's own colours, no AI ------------------------------

function hsl(hex) {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

const hueDistance = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/**
 * A colour scheme from a logo's measured colours (most common first), with
 * no AI: primary = the most common clearly coloured shade; accent = the next
 * one of a different hue (or a lighter shade of primary); text = primary's
 * hue, darkened almost to black. Cleaned by normalizeScheme, so it passes the
 * same WCAG checks as the AI schemes. Returns null without usable colours.
 */
export function schemeFromPalette(palette) {
  const colours = (palette || []).filter(isHex).map((hex) => ({ hex: hex.toLowerCase(), ...hsl(hex) }));
  if (!colours.length) return null;
  const vivid = colours.filter((c) => c.s >= 0.2 && c.l > 0.08 && c.l < 0.92);
  const primary = vivid[0] || colours[0];
  const other = vivid.find((c) => c !== primary && hueDistance(c.h, primary.h) >= 30);
  const accent = other ? other.hex : mix(primary.hex, WHITE, 0.35);
  const text = mix(primary.hex, "#000000", 0.82);
  const scheme = normalizeScheme({
    name: "From your logo",
    description: other ? "Main and second colour of your logo, with a dark text in the same hue." : "Your logo's main colour, a lighter shade of it as accent, and a dark text in the same hue.",
    primary: primary.hex,
    accent,
    text,
  });
  return scheme && { ...scheme, palette: colours.map((c) => c.hex) };
}
