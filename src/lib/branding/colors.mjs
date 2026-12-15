// EKP E1.3 / RFP A7 (F1-M2): org branding colours. Pure, so the settings
// registry, the org layout (server) and the tests share one copy.

export const DEFAULT_BRANDING = Object.freeze({
  primary: null, // null = the built-in blue
  accent: null,
  logoKey: null,
  logoVersion: null,
});

export const LOGO_MAX_BYTES = 1024 * 1024;
export const LOGO_TYPES = Object.freeze({ "image/png": "png", "image/jpeg": "jpg" });

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (x) => typeof x === "string" && HEX.test(x);

export function validBranding(x) {
  return x !== null && typeof x === "object" && !Array.isArray(x)
    && (x.primary === null || isHex(x.primary))
    && (x.accent === null || isHex(x.accent))
    && (x.logoKey === null || (typeof x.logoKey === "string" && x.logoKey.startsWith("branding/")))
    && (x.logoVersion === null || (typeof x.logoVersion === "string" && x.logoVersion.length <= 40));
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
const WHITE = "#ffffff";
const DARK = "#0a0f1c"; // globals.css .dark --background

// The closest shade (darkening, then lightening) that passes AA against `against`.
function closestPassing(hex, against) {
  for (let i = 1; i <= 20; i += 1) {
    const darker = mix(hex, "#000000", i * 0.05);
    if (contrastRatio(darker, against) >= AA_NORMAL_TEXT) return darker;
    const lighter = mix(hex, "#ffffff", i * 0.05);
    if (contrastRatio(lighter, against) >= AA_NORMAL_TEXT) return lighter;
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
  if (!branding || !validBranding(branding)) return "";
  const lines = [];
  if (branding.primary) {
    const p = brandPalette(branding.primary);
    for (const [shade, value] of Object.entries(p)) lines.push(`--primary-${shade}:${value};`);
    lines.push(`--primary:${p[600]};`);
  }
  if (branding.accent) lines.push(`--brand-accent:${branding.accent.toLowerCase()};`);
  if (!lines.length) return "";
  const body = lines.join("");
  // The same palette in dark mode: globals.css sets --primary there too.
  return `:root{${body}}.dark{${body}}`;
}

// The first bytes of a PNG or JPEG. SVG and anything else is refused.
export function sniffLogoType(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}
