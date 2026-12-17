// EKP E1.3 / A7 (F1-M2): AI-suggested colour schemes from the org's logo.
// One gpt-4o-mini call with the logo image, using the org's own OpenAI key.
// Every scheme is cleaned by normalizeScheme, so a colour that fails WCAG AA
// is replaced before the admin sees it.

import { isHex, normalizeScheme } from "./colors.mjs";

export const SUGGEST_MODEL = "gpt-4o-mini";

const SYSTEM = `You are a brand designer setting up the colours of a business web application from a company's logo.
Return JSON only: {"schemes":[{"name","description","primary","accent","text"}]} with exactly 4 schemes.
- primary: the main brand colour for buttons (white text sits on it), links and the active menu item. It must be dark enough for white text (WCAG AA 4.5:1).
- accent: a secondary highlight colour that goes with primary (stripes, badges, small highlights). It sits on a white page, so it must be clearly visible there: never white, near-white or very pale (at least 3:1 against white).
- text: the colour of headings and body text on a white page. Very dark and easy to read (WCAG AA 4.5:1 on white); it may carry a hint of the brand hue.
- All colours as #rrggbb hex.
- Scheme 1 stays closest to the logo's own main colour. Scheme 2 is calm and professional (muted). Scheme 3 has the highest contrast for accessibility. Scheme 4 uses a complementary accent.
- name: 2-4 words. description: one sentence on the feel and where each colour shows.`;

/**
 * @param {object} args
 * @param {object} args.openai  an OpenAI client
 * @param {string} args.imageDataUrl  data:image/png|jpeg;base64,…
 * @param {string[]} [args.palette]  colours measured from the logo, most common first
 * @returns {Promise<Array>} up to 4 normalized schemes
 */
export async function suggestBrandSchemes({ openai, imageDataUrl, palette = [] }) {
  const measured = palette.filter(isHex).slice(0, 8);
  const res = await openai.chat.completions.create({
    model: SUGGEST_MODEL,
    temperature: 0.4,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: [
          { type: "text", text: measured.length ? `Colours measured in the logo, most common first: ${measured.join(", ")}.` : "Suggest schemes for this logo." },
          { type: "image_url", image_url: { url: imageDataUrl, detail: "low" } },
        ],
      },
    ],
  });
  let parsed;
  try {
    parsed = JSON.parse(res.choices?.[0]?.message?.content || "{}");
  } catch {
    parsed = {};
  }
  const schemes = (Array.isArray(parsed.schemes) ? parsed.schemes : []).map(normalizeScheme).filter(Boolean).slice(0, 4);
  return schemes;
}
