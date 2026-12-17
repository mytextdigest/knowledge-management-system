"use client";

// EKP E1.3 / RFP A7 (F1-M2): Org Settings → Branding (super admin).
// Three ways to set the look:
//   Default: the built-in KMS look; saved custom values are kept.
//   Manual: upload a logo, pick primary, accent and text colours.
//   AI suggestions: upload a logo; the org's OpenAI key suggests colour
//     schemes (with text colour), each checked for WCAG AA, applied in one click.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, CheckCircle2, ImageUp, Loader2, Palette, RotateCcw, Sparkles, Trash2, Upload, Wand2,
} from "lucide-react";
import { notifyBrandingChanged } from "@/lib/branding/events";
import { LOGO_MAX_BYTES, checkBrandColor, checkTextColor, isHex, schemeFromPalette } from "@/lib/branding/colors.mjs";

const INPUT = "rounded-lg border border-gray-300 bg-white p-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";
const SECTION = "space-y-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700";
const PRIMARY_BTN = "flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50";
const SECONDARY_BTN = "flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-800";
const KMS_DEFAULT = { primary: "#2563eb", accent: "#60a5fa", text: "#171717" };

const MODES = [
  { id: "default", label: "Default", icon: RotateCcw, hint: "The built-in KMS look" },
  { id: "manual", label: "Manual", icon: Palette, hint: "Upload a logo, pick colours" },
  { id: "ai", label: "AI suggestions", icon: Sparkles, hint: "Colour schemes from your logo" },
];

// The most common colours of an image (client-side, no upload): skips
// transparent, near-white and near-black pixels, which are usually background.
function measurePalette(img) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (min > 235 || max < 20) continue;
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const cur = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    buckets.set(key, { n: cur.n + 1, r: cur.r + r, g: cur.g + g, b: cur.b + b });
  }
  return [...buckets.values()]
    .sort((x, y) => y.n - x.n)
    .slice(0, 6)
    .map(({ n, r, g, b }) => `#${[r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("")}`);
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not open the image"));
    img.src = src;
  });
}

function checkLogoFile(file) {
  if (file.size > LOGO_MAX_BYTES) return `That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The logo limit is 1 MB.`;
  if (!["image/png", "image/jpeg"].includes(file.type)) return "The logo must be a PNG or JPG image. SVG is not accepted.";
  return null;
}

function ContrastBox({ check, onUse }) {
  if (!check) return null;
  return (
    <div className={`rounded-lg p-3 text-xs ${check.ok ? "bg-green-50 text-green-800 dark:bg-green-950/30 dark:text-green-300" : "bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"}`}>
      <p className="mb-1 flex items-center gap-1.5 font-medium">
        {check.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
        {check.ok ? "Passes WCAG AA contrast" : "Some text may be hard to read (WCAG AA needs 4.5:1)"}
      </p>
      <ul className="space-y-0.5">
        {check.checks.map((c) => <li key={c.id}>{c.pass ? "✓" : "✗"} {c.label}: {c.ratio}:1</li>)}
      </ul>
      {check.suggestion && onUse && (
        <button type="button" onClick={() => onUse(check.suggestion)} className="mt-2 flex items-center gap-2 rounded-md border border-current px-2 py-1">
          <span className="h-3 w-3 rounded-sm" style={{ background: check.suggestion }} />
          Use {check.suggestion} instead
        </button>
      )}
    </div>
  );
}

function ColorField({ label, hint, value, onChange, kind = "brand", fallback }) {
  const valid = !value || isHex(value);
  const check = value && isHex(value) ? (kind === "text" ? checkTextColor(value) : kind === "brand" ? checkBrandColor(value) : null) : null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <p className="text-xs text-gray-500">{hint}</p>
      <div className="flex items-center gap-2">
        <input type="color" value={isHex(value) ? value : fallback} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-gray-300 dark:border-gray-700" aria-label={`${label} picker`} />
        <input className={`${INPUT} w-32 font-mono ${valid ? "" : "border-red-400"}`} value={value || ""} placeholder="default" onChange={(e) => onChange(e.target.value.trim() || null)} aria-label={`${label} hex`} />
        {value && <button type="button" onClick={() => onChange(null)} className="text-xs text-gray-500 hover:underline">Use default</button>}
      </div>
      <ContrastBox check={check} onUse={onChange} />
    </div>
  );
}

// A small mock of the app in a scheme's colours.
function SchemePreview({ primary, accent, text, logo, name }) {
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${primary}, ${accent})` }} />
      <div className="space-y-2 p-3">
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo ? <img src={logo} alt="" className="h-6 w-6 object-contain" /> : null}
          <p className="truncate text-sm font-bold" style={{ color: text }}>{name || "Knowledge Hub"}</p>
        </div>
        <p className="text-xs" style={{ color: text }}>Find procedures, decisions and experts in one place. <span className="underline" style={{ color: primary }}>Open a document</span></p>
        <div className="flex items-center gap-2">
          <span className="rounded-md px-2.5 py-1 text-xs font-medium text-white" style={{ background: primary }}>Search</span>
          <span className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white" style={{ background: accent }}>New</span>
        </div>
      </div>
    </div>
  );
}

function Swatch({ color, label }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
      <span className="h-4 w-4 rounded border border-gray-200" style={{ background: color }} />
      {label} <span className="font-mono">{color}</span>
    </span>
  );
}

export default function BrandingSettings({ orgId, orgName }) {
  const router = useRouter();
  const fileRef = useRef(null);
  const aiFileRef = useRef(null);
  const [branding, setBranding] = useState(null);
  const [hasApiKey, setHasApiKey] = useState(null);
  const [tab, setTab] = useState("manual");
  const [colors, setColors] = useState({ primary: null, accent: null, text: null });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState("");

  // AI suggestions
  const [aiLogo, setAiLogo] = useState(null); // { file, dataUrl } or { current: true, dataUrl }
  const [schemes, setSchemes] = useState([]);

  // Manual: colours detected from the logo in the browser (no AI)
  const [detected, setDetected] = useState(null);
  const [detectNote, setDetectNote] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/org/${orgId}/branding`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Unable to load branding");
        if (!live) return;
        setBranding(data);
        setColors({ primary: data.primary, accent: data.accent, text: data.text });
        setTab(data.mode === "default" ? "default" : "manual");
      })
      .catch((e) => live && setError(e.message));
    fetch(`/api/org/${orgId}/settings`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => live && setHasApiKey(Boolean(data?.hasApiKey)))
      .catch(() => live && setHasApiKey(false));
    return () => { live = false; };
  }, [orgId]);

  const say = (msg) => { setError(""); setStatus(msg); };
  const dirty = branding && (colors.primary !== branding.primary || colors.accent !== branding.accent || colors.text !== branding.text);
  const invalid = [colors.primary, colors.accent, colors.text].some((c) => c && !isHex(c));
  const hasSavedCustom = branding && (branding.primary || branding.accent || branding.text || branding.savedLogoUrl);

  async function patch(body) {
    const r = await fetch(`/api/org/${orgId}/branding`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || "Save failed");
    setBranding(data);
    setColors({ primary: data.primary, accent: data.accent, text: data.text });
    router.refresh(); // re-render the org layout with the new CSS variables
    notifyBrandingChanged(); // and the sidebar logo
    return data;
  }

  async function uploadFile(file) {
    const form = new FormData();
    form.append("file", file);
    const r = await fetch(`/api/org/${orgId}/branding/logo`, { method: "POST", body: form });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || "Upload failed");
    return data.logoUrl;
  }

  async function run(name, fn) {
    setError(""); setStatus(""); setBusy(name);
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(""); }
  }

  const setMode = (mode) => run("mode", async () => {
    await patch({ mode });
    say(mode === "default" ? "Switched to the default KMS look. Your custom logo and colours are kept." : "Your custom branding is back on.");
  });

  const saveColors = () => run("colors", async () => {
    await patch({ ...colors, mode: "custom" });
    say("Colours saved. The app now uses them for everyone.");
  });

  // Measures the logo's colours in the browser and builds a scheme from them.
  async function detectColours(src) {
    setDetectNote("");
    try {
      const scheme = schemeFromPalette(measurePalette(await loadImage(src)));
      setDetected(scheme);
      if (!scheme) setDetectNote("No clear colours found in this logo (it may be black and white). Pick colours below.");
    } catch {
      setDetected(null);
      setDetectNote("Couldn't read the logo's colours. Pick colours below.");
    }
  }

  async function uploadLogo(file) {
    if (!file) return;
    const problem = checkLogoFile(file);
    if (problem) { setError(problem); setStatus(""); return; }
    await run("logo", async () => {
      const logoUrl = await uploadFile(file);
      setBranding((b) => ({ ...b, mode: "custom", savedLogoUrl: logoUrl, logoUrl }));
      router.refresh();
      notifyBrandingChanged();
      say("Logo uploaded. It shows in the sidebar, on Home and in the browser tab.");
      await detectColours(await readFile(file));
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  function useDetected() {
    setColors({ primary: detected.primary, accent: detected.accent, text: detected.text });
    say("Detected colours loaded below. Check the preview, then click Save colours.");
  }

  const removeLogo = () => run("logo", async () => {
    const r = await fetch(`/api/org/${orgId}/branding/logo`, { method: "DELETE" });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || "Remove failed");
    setBranding((b) => ({ ...b, savedLogoUrl: null, logoUrl: null }));
    router.refresh();
    notifyBrandingChanged();
    say("Logo removed.");
  });

  async function suggest(source) {
    setSchemes([]);
    await run("suggest", async () => {
      let body;
      if (source.current) {
        body = { useCurrentLogo: true };
      } else {
        let palette = [];
        try { palette = measurePalette(await loadImage(source.dataUrl)); } catch { /* the AI still sees the image */ }
        body = { image: source.dataUrl, palette };
      }
      const r = await fetch(`/api/org/${orgId}/branding/suggest`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Suggestion failed");
      setSchemes(data.schemes || []);
    });
  }

  async function pickAiLogo(file) {
    if (!file) return;
    const problem = checkLogoFile(file);
    if (problem) { setError(problem); setStatus(""); return; }
    const dataUrl = await readFile(file);
    const source = { file, dataUrl };
    setAiLogo(source);
    if (aiFileRef.current) aiFileRef.current.value = "";
    await suggest(source);
  }

  const applyScheme = (scheme) => run(`apply-${scheme.name}`, async () => {
    if (aiLogo?.file) {
      const logoUrl = await uploadFile(aiLogo.file);
      setBranding((b) => ({ ...b, savedLogoUrl: logoUrl }));
    }
    await patch({ mode: "custom", primary: scheme.primary, accent: scheme.accent, text: scheme.text });
    say(`"${scheme.name}" applied${aiLogo?.file ? " with the new logo" : ""}. Everyone sees it on their next page load.`);
  });

  function fineTune(scheme) {
    setColors({ primary: scheme.primary, accent: scheme.accent, text: scheme.text });
    setTab("manual");
    say("Scheme loaded into Manual. Adjust it, then click Save colours.");
  }

  if (error && !branding) return <p className="text-sm text-red-600">{error}</p>;
  if (!branding) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary-600" /></div>;

  const isDefault = branding.mode === "default";

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Branding</h2>
        <p className="text-sm text-gray-500">Your logo and colours, applied across the app for every member.</p>
        <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-200">
          Now using: <span className="font-semibold">{isDefault ? "KMS default" : "Your custom branding"}</span>
        </p>
      </div>

      <div role="tablist" className="grid gap-2 sm:grid-cols-3">
        {MODES.map(({ id, label, icon: Icon, hint }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => { setTab(id); setError(""); setStatus(""); }}
            className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${tab === id ? "border-primary-500 bg-primary-50 dark:bg-primary-950/30" : "border-gray-200 hover:border-gray-300 dark:border-gray-700"}`}
          >
            <Icon className="mt-0.5 h-5 w-5 text-primary-600 dark:text-primary-400" />
            <span>
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block text-xs text-gray-500">{hint}</span>
            </span>
          </button>
        ))}
      </div>

      {tab === "default" && (
        <section className={SECTION}>
          <h3 className="font-medium">Default KMS look</h3>
          <p className="text-sm text-gray-500">The built-in blue, the KMS logo and the standard text colours. Your saved logo and colours are kept, so you can switch back at any time.</p>
          <div className="max-w-sm"><SchemePreview {...KMS_DEFAULT} logo="/logo.png" name={orgName} /></div>
          <div className="flex flex-wrap gap-2">
            {isDefault ? (
              <>
                <span className="flex items-center gap-1.5 text-sm text-green-700 dark:text-green-400"><CheckCircle2 className="h-4 w-4" />The default look is on.</span>
                {hasSavedCustom && <button type="button" disabled={busy !== ""} onClick={() => setMode("custom")} className={SECONDARY_BTN}>{busy === "mode" && <Loader2 className="h-4 w-4 animate-spin" />}Switch back to my custom branding</button>}
              </>
            ) : (
              <button type="button" disabled={busy !== ""} onClick={() => setMode("default")} className={PRIMARY_BTN}>
                {busy === "mode" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}Revert to default
              </button>
            )}
          </div>
        </section>
      )}

      {tab === "manual" && (
        <>
          <section className={SECTION}>
            <h3 className="font-medium">Logo</h3>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50 dark:border-gray-700 dark:bg-gray-800">
                {branding.savedLogoUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={branding.savedLogoUrl} alt="Current logo" className="max-h-16 max-w-16 object-contain" />
                  : <span className="text-xs text-gray-400">KMS logo</span>}
              </div>
              <div className="space-y-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => uploadLogo(e.target.files?.[0])} />
                <div className="flex gap-2">
                  <button type="button" disabled={busy !== ""} onClick={() => fileRef.current?.click()} className={PRIMARY_BTN}>
                    {busy === "logo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Upload logo
                  </button>
                  {branding.savedLogoUrl && (
                    <button type="button" disabled={busy !== ""} onClick={() => detectColours(`/api/org/${orgId}/branding/logo?inline=1&t=${Date.now()}`)} className={SECONDARY_BTN}><Palette className="h-4 w-4" />Detect colours</button>
                  )}
                  {branding.savedLogoUrl && (
                    <button type="button" disabled={busy !== ""} onClick={removeLogo} className={SECONDARY_BTN}><Trash2 className="h-4 w-4" />Remove</button>
                  )}
                </div>
                <p className="text-xs text-gray-500">PNG or JPG, up to 1 MB. A square image works best. Colours are detected from the logo when you upload it.</p>
              </div>
            </div>

            {detectNote && <p className="text-sm text-gray-500">{detectNote}</p>}
            {detected && (
              <div className="space-y-3 rounded-xl border border-primary-200 bg-primary-50/40 p-3 dark:border-primary-900 dark:bg-primary-950/20">
                <div>
                  <p className="text-sm font-semibold">Colours detected from your logo</p>
                  <p className="text-xs text-gray-500">{detected.description} Worked out in your browser, without AI.</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-gray-500">Found in the logo:</span>
                  {detected.palette.map((c) => <span key={c} title={c} className="h-5 w-5 rounded border border-gray-200" style={{ background: c }} />)}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <SchemePreview primary={detected.primary} accent={detected.accent} text={detected.text} logo={branding.savedLogoUrl} name={orgName} />
                  <div className="space-y-2">
                    <Swatch color={detected.primary} label="Primary" />
                    <Swatch color={detected.accent} label="Accent" />
                    <Swatch color={detected.text} label="Text" />
                    {detected.adjusted?.length > 0 && (
                      <p className="text-xs text-amber-700 dark:text-amber-400">Adjusted for readability: {detected.adjusted.map((a) => `${a.field} ${a.from} → ${a.to}`).join(", ")}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={useDetected} className={PRIMARY_BTN}>Use these colours</button>
                  <button type="button" onClick={() => { setDetected(null); setDetectNote(""); }} className={SECONDARY_BTN}>Dismiss</button>
                </div>
              </div>
            )}
          </section>

          <section className={SECTION}>
            <h3 className="font-medium">Colours</h3>
            <div className="grid gap-6 md:grid-cols-3">
              <ColorField label="Primary colour" hint="Buttons, links, active menu items and highlights." value={colors.primary} fallback={KMS_DEFAULT.primary} onChange={(v) => { setColors((c) => ({ ...c, primary: v })); setStatus(""); }} />
              <ColorField label="Accent colour" kind="accent" hint="The stripe on the Home header and small highlights." value={colors.accent} fallback={KMS_DEFAULT.accent} onChange={(v) => { setColors((c) => ({ ...c, accent: v })); setStatus(""); }} />
              <ColorField label="Text colour" kind="text" hint="Headings and body text in light mode. Dark mode keeps light text." value={colors.text} fallback={KMS_DEFAULT.text} onChange={(v) => { setColors((c) => ({ ...c, text: v })); setStatus(""); }} />
            </div>
            <div className="max-w-sm">
              <p className="mb-1 text-xs text-gray-500">Preview</p>
              <SchemePreview primary={isHex(colors.primary) ? colors.primary : KMS_DEFAULT.primary} accent={isHex(colors.accent) ? colors.accent : KMS_DEFAULT.accent} text={isHex(colors.text) ? colors.text : KMS_DEFAULT.text} logo={branding.savedLogoUrl || "/logo.png"} name={orgName} />
            </div>
            <div className="flex items-center gap-3 border-t border-gray-200 pt-3 dark:border-gray-700">
              <button type="button" disabled={(!dirty && !isDefault) || invalid || busy !== ""} onClick={saveColors} className={PRIMARY_BTN}>
                {busy === "colors" && <Loader2 className="h-4 w-4 animate-spin" />}{isDefault && !dirty ? "Use these colours" : "Save colours"}
              </button>
              {invalid && <span className="text-xs text-red-600">Use a colour like #1d4ed8.</span>}
              {isDefault && <span className="text-xs text-gray-500">The default look is on: saving switches to your custom branding.</span>}
            </div>
          </section>
        </>
      )}

      {tab === "ai" && (
        <section className={SECTION}>
          <h3 className="flex items-center gap-2 font-medium"><Wand2 className="h-4 w-4 text-primary-600" />AI colour schemes from your logo</h3>
          {hasApiKey === false ? (
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              AI suggestions use your organization&apos;s OpenAI API key, and none is set yet.{" "}
              <Link href={`/org/${orgId}/settings?tab=apikey`} className="font-medium underline">Add it in Org Settings → API Key</Link>, then come back here.
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-500">
                Upload your logo and AI suggests four colour schemes, each with button, accent and text colours. Every scheme is checked for readability (WCAG AA) and adjusted if needed. Nothing changes until you click Apply. Uses one small request on your OpenAI key.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <input ref={aiFileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => pickAiLogo(e.target.files?.[0])} />
                <button type="button" disabled={busy !== ""} onClick={() => aiFileRef.current?.click()} className={PRIMARY_BTN}>
                  <ImageUp className="h-4 w-4" />Upload a logo
                </button>
                {branding.savedLogoUrl && (
                  <button type="button" disabled={busy !== ""} onClick={() => { const s = { current: true, dataUrl: branding.savedLogoUrl }; setAiLogo(s); suggest(s); }} className={SECONDARY_BTN}>
                    Use my current logo
                  </button>
                )}
                {aiLogo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={aiLogo.dataUrl} alt="Logo being analysed" className="h-12 w-12 rounded border border-gray-200 object-contain" />
                )}
                {aiLogo && !busy && <button type="button" onClick={() => suggest(aiLogo)} className="text-sm text-primary-600 hover:underline">Suggest again</button>}
              </div>

              {busy === "suggest" && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Looking at your logo and building schemes…</p>}

              {schemes.length > 0 && (
                <div className="grid gap-4 md:grid-cols-2">
                  {schemes.map((s) => (
                    <div key={s.name} className="space-y-3 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                      <div>
                        <p className="font-semibold">{s.name}</p>
                        {s.description && <p className="text-xs text-gray-500">{s.description}</p>}
                      </div>
                      <SchemePreview primary={s.primary} accent={s.accent} text={s.text} logo={aiLogo?.dataUrl} name={orgName} />
                      <div className="flex flex-wrap gap-3">
                        <Swatch color={s.primary} label="Primary" />
                        <Swatch color={s.accent} label="Accent" />
                        <Swatch color={s.text} label="Text" />
                      </div>
                      {s.adjusted?.length > 0 && (
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                          Adjusted for readability: {s.adjusted.map((a) => `${a.field} ${a.from} → ${a.to}`).join(", ")}
                        </p>
                      )}
                      <div className="flex gap-2">
                        <button type="button" disabled={busy !== ""} onClick={() => applyScheme(s)} className={PRIMARY_BTN}>
                          {busy === `apply-${s.name}` && <Loader2 className="h-4 w-4 animate-spin" />}Apply
                        </button>
                        <button type="button" disabled={busy !== ""} onClick={() => fineTune(s)} className={SECONDARY_BTN}>Fine-tune in Manual</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {status && <p className="text-sm text-green-600">{status}</p>}
    </div>
  );
}
