"use client";

// EKP E1.3 / RFP A7 (F1-M2): Org Settings → Branding (super admin).
// Logo (PNG/JPG ≤ 1 MB) and primary/accent colours with a WCAG AA check.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, Trash2, Upload } from "lucide-react";
import { LOGO_MAX_BYTES, checkBrandColor, isHex } from "@/lib/branding/colors.mjs";

const INPUT = "rounded-lg border border-gray-300 bg-white p-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";
const SECTION = "space-y-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700";
const DEFAULT_PRIMARY = "#2563eb";

function ColorField({ label, hint, value, onChange }) {
  const valid = !value || isHex(value);
  const check = value && isHex(value) ? checkBrandColor(value) : null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <p className="text-xs text-gray-500">{hint}</p>
      <div className="flex items-center gap-2">
        <input type="color" value={isHex(value) ? value : DEFAULT_PRIMARY} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-gray-300 dark:border-gray-700" aria-label={`${label} picker`} />
        <input className={`${INPUT} w-32 font-mono ${valid ? "" : "border-red-400"}`} value={value || ""} placeholder="default" onChange={(e) => onChange(e.target.value.trim() || null)} aria-label={`${label} hex`} />
        {value && <button type="button" onClick={() => onChange(null)} className="text-xs text-gray-500 hover:underline">Use default</button>}
      </div>
      {check && (
        <div className={`rounded-lg p-3 text-xs ${check.ok ? "bg-green-50 text-green-800 dark:bg-green-950/30 dark:text-green-300" : "bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"}`}>
          <p className="mb-1 flex items-center gap-1.5 font-medium">
            {check.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {check.ok ? "Passes WCAG AA contrast" : "Some text may be hard to read (WCAG AA needs 4.5:1)"}
          </p>
          <ul className="space-y-0.5">
            {check.checks.map((c) => <li key={c.id}>{c.pass ? "✓" : "✗"} {c.label}: {c.ratio}:1</li>)}
          </ul>
          {check.suggestion && (
            <button type="button" onClick={() => onChange(check.suggestion)} className="mt-2 flex items-center gap-2 rounded-md border border-current px-2 py-1">
              <span className="h-3 w-3 rounded-sm" style={{ background: check.suggestion }} />
              Use {check.suggestion} instead
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function BrandingSettings({ orgId }) {
  const router = useRouter();
  const fileRef = useRef(null);
  const [branding, setBranding] = useState(null);
  const [colors, setColors] = useState({ primary: null, accent: null });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/org/${orgId}/branding`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Unable to load branding");
        if (!live) return;
        setBranding(data);
        setColors({ primary: data.primary, accent: data.accent });
      })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [orgId]);

  const dirty = branding && (colors.primary !== branding.primary || colors.accent !== branding.accent);
  const invalid = (colors.primary && !isHex(colors.primary)) || (colors.accent && !isHex(colors.accent));

  async function saveColors() {
    setError(""); setStatus(""); setBusy("colors");
    try {
      const r = await fetch(`/api/org/${orgId}/branding`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(colors) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Save failed");
      setBranding(data);
      setColors({ primary: data.primary, accent: data.accent });
      setStatus("Colours saved. The app now uses them for everyone.");
      router.refresh(); // re-render the org layout so this page picks up the new CSS variables
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  async function uploadLogo(file) {
    if (!file) return;
    setError(""); setStatus("");
    if (file.size > LOGO_MAX_BYTES) {
      setError(`That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The logo limit is 1 MB.`);
      return;
    }
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setError("The logo must be a PNG or JPG image. SVG is not accepted.");
      return;
    }
    setBusy("logo");
    try {
      const form = new FormData();
      form.append("file", file);
      const r = await fetch(`/api/org/${orgId}/branding/logo`, { method: "POST", body: form });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Upload failed");
      setBranding((b) => ({ ...b, logoUrl: data.logoUrl }));
      setStatus("Logo uploaded. It shows in the sidebar, on Home and in the browser tab.");
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeLogo() {
    setError(""); setStatus(""); setBusy("logo");
    try {
      const r = await fetch(`/api/org/${orgId}/branding/logo`, { method: "DELETE" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Remove failed");
      setBranding((b) => ({ ...b, logoUrl: null }));
      setStatus("Logo removed.");
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  if (error && !branding) return <p className="text-sm text-red-600">{error}</p>;
  if (!branding) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary-600" /></div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Branding</h2>
        <p className="text-sm text-gray-500">Your logo and colours, applied across the app for every member, in light and dark mode.</p>
      </div>

      <section className={SECTION}>
        <h3 className="font-medium">Logo</h3>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50 dark:border-gray-700 dark:bg-gray-800">
            {branding.logoUrl
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={branding.logoUrl} alt="Current logo" className="max-h-16 max-w-16 object-contain" />
              : <span className="text-xs text-gray-400">KMS logo</span>}
          </div>
          <div className="space-y-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => uploadLogo(e.target.files?.[0])} />
            <div className="flex gap-2">
              <button type="button" disabled={busy !== ""} onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-lg bg-primary-600 px-3 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50">
                {busy === "logo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Upload logo
              </button>
              {branding.logoUrl && (
                <button type="button" disabled={busy !== ""} onClick={removeLogo} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><Trash2 className="h-4 w-4" />Remove</button>
              )}
            </div>
            <p className="text-xs text-gray-500">PNG or JPG, up to 1 MB. A square image works best.</p>
          </div>
        </div>
      </section>

      <section className={SECTION}>
        <h3 className="font-medium">Colours</h3>
        <div className="grid gap-6 md:grid-cols-2">
          <ColorField label="Primary colour" hint="Buttons, links, active menu items and highlights." value={colors.primary} onChange={(v) => { setColors((c) => ({ ...c, primary: v })); setStatus(""); }} />
          <ColorField label="Accent colour" hint="The stripe on the Home page header." value={colors.accent} onChange={(v) => { setColors((c) => ({ ...c, accent: v })); setStatus(""); }} />
        </div>
        <div className="flex items-center gap-3 border-t border-gray-200 pt-3 dark:border-gray-700">
          <button type="button" disabled={!dirty || invalid || busy !== ""} onClick={saveColors} className="flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50">
            {busy === "colors" && <Loader2 className="h-4 w-4 animate-spin" />}Save colours
          </button>
          {invalid && <span className="text-xs text-red-600">Use a colour like #1d4ed8.</span>}
        </div>
      </section>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {status && <p className="text-sm text-green-600">{status}</p>}
    </div>
  );
}
