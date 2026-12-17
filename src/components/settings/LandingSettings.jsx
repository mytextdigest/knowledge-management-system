"use client";

// EKP E1.2 (F1-M2): Org Settings → Home page (E1's "landing page"). Super admin edits; dept
// admin reads. Saved to the F5 setting `landing.config` (audited).

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Eye, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import LandingView from "@/components/landing/LandingView";
import {
  LANDING_LIMITS, LANDING_WIDGETS, QUICK_LINK_ICONS, isHttpUrl, landingConfigProblem,
} from "@/lib/landing/config.mjs";

const INPUT = "w-full rounded-lg border border-gray-300 bg-white p-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";
const SECTION = "space-y-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700";
const SMALL_BTN = "rounded-md border border-gray-300 p-1.5 text-gray-600 hover:bg-gray-50 disabled:opacity-40 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800";
const TYPE_LABELS = { document: "Document", topic: "Topic", term: "Taxonomy term", link: "Link" };
const ROLE_LABELS = { super_admin: "Super Admin", dept_admin: "Dept Admin", employee: "Employee", guest: "Guest" };

function move(list, index, delta) {
  const next = [...list];
  const target = index + delta;
  if (target < 0 || target >= next.length) return list;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function RowControls({ index, length, onMove, onRemove, disabled }) {
  return (
    <div className="flex shrink-0 gap-1">
      <button type="button" className={SMALL_BTN} disabled={disabled || index === 0} onClick={() => onMove(-1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
      <button type="button" className={SMALL_BTN} disabled={disabled || index === length - 1} onClick={() => onMove(1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
      {onRemove && <button type="button" className={SMALL_BTN} disabled={disabled} onClick={onRemove} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></button>}
    </div>
  );
}

function Counter({ value, max }) {
  return <span className={`text-xs ${value.length > max ? "text-red-600" : "text-gray-400"}`}>{value.length}/{max}</span>;
}

export default function LandingSettings({ orgId }) {
  const [config, setConfig] = useState(null);
  const [saved, setSaved] = useState(null);
  const [labels, setLabels] = useState({});
  const [editable, setEditable] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  const [pickQuery, setPickQuery] = useState("");
  const [pickResults, setPickResults] = useState([]);
  const [picking, setPicking] = useState(false);
  const [linkDraft, setLinkDraft] = useState({ label: "", url: "" });

  const [members, setMembers] = useState([]);
  const [previewAs, setPreviewAs] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/org/${orgId}/landing?edit=1`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Unable to load the landing page settings");
        if (!live) return;
        setConfig(data.config);
        setSaved(JSON.stringify(data.config));
        setLabels(data.labels || {});
        setEditable(Boolean(data.editable));
      })
      .catch((e) => live && setError(e.message));
    fetch(`/api/org/${orgId}/members`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => live && setMembers(Array.isArray(rows) ? rows : []))
      .catch(() => {});
    return () => { live = false; };
  }, [orgId]);

  const dirty = config && saved !== JSON.stringify(config);
  const problem = useMemo(() => (config ? landingConfigProblem(config) : null), [config]);
  const update = (patch) => { setConfig((c) => ({ ...c, ...patch })); setStatus(""); };
  const disabled = !editable;

  async function runPick(e) {
    e?.preventDefault();
    if (pickQuery.trim().length < 2) return;
    setPicking(true);
    try {
      const r = await fetch(`/api/org/${orgId}/landing?pick=${encodeURIComponent(pickQuery.trim())}`);
      const data = await r.json();
      setPickResults(r.ok ? data.items || [] : []);
    } finally {
      setPicking(false);
    }
  }

  function addFeatured(item) {
    if (config.featured.length >= LANDING_LIMITS.featured) return;
    if (item.type !== "link" && config.featured.some((f) => f.type === item.type && f.id === item.id)) return;
    if (item.type !== "link") setLabels((l) => ({ ...l, [`${item.type}:${item.id}`]: { label: item.label, note: null } }));
    update({ featured: [...config.featured, item.type === "link" ? { type: "link", label: item.label, url: item.url } : { type: item.type, id: item.id }] });
  }

  async function save() {
    setError(""); setStatus(""); setSaving(true);
    try {
      const r = await fetch(`/api/org/${orgId}/landing`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ config }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Save failed");
      setConfig(data.config);
      setSaved(JSON.stringify(data.config));
      setLabels(data.labels || {});
      setStatus("Saved. Everyone sees the new landing page on their next page load.");
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function runPreview() {
    setError(""); setPreviewing(true);
    try {
      const r = await fetch(`/api/org/${orgId}/landing`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ config, previewAsUserId: previewAs || null }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Preview failed");
      const member = members.find((m) => m.userId === previewAs);
      setPreview({ data, who: member ? (member.name || member.email) : "you" });
    } catch (e) {
      setError(e.message);
    } finally {
      setPreviewing(false);
    }
  }

  if (error && !config) return <p className="text-sm text-red-600">{error}</p>;
  if (!config) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary-600" /></div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Home page</h2>
        <p className="text-sm text-gray-500">
          What every member sees when they open Home. Featured items a member can&apos;t open are left out for them.
          {!editable && " Only a super admin can change it."}
        </p>
      </div>

      <fieldset disabled={disabled} className="space-y-5">
        <section className={SECTION}>
          <h3 className="font-medium">Header</h3>
          <label className="block text-sm">
            <span className="flex justify-between"><span>Title</span><Counter value={config.title} max={LANDING_LIMITS.title} /></span>
            <input className={INPUT} value={config.title} onChange={(e) => update({ title: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="flex justify-between"><span>Welcome text (Markdown)</span><Counter value={config.welcome} max={LANDING_LIMITS.welcome} /></span>
            <textarea rows={5} className={INPUT} value={config.welcome} onChange={(e) => update({ welcome: e.target.value })} placeholder="Welcome to the knowledge hub. **Start here:** …" />
          </label>
        </section>

        <section className={SECTION}>
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Featured content</h3>
            <span className="text-xs text-gray-400">{config.featured.length}/{LANDING_LIMITS.featured}</span>
          </div>
          {config.featured.length === 0 && <p className="text-sm text-gray-500">Nothing featured yet.</p>}
          <ul className="space-y-2">
            {config.featured.map((item, i) => {
              const info = item.type === "link" ? { label: item.label, note: item.url } : labels[`${item.type}:${item.id}`] || { label: "Not found", note: "removed or not in this organization" };
              return (
                <li key={`${item.type}-${item.id || item.url}-${i}`} className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-sm"><span className="mr-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">{TYPE_LABELS[item.type]}</span><span className="font-medium">{info.label}</span></p>
                    {info.note && <p className="truncate text-xs text-gray-500">{info.note}</p>}
                    <input className={INPUT} placeholder="Caption (optional)" value={item.caption || ""} maxLength={LANDING_LIMITS.caption}
                      onChange={(e) => update({ featured: config.featured.map((f, j) => (j === i ? { ...f, caption: e.target.value || undefined } : f)) })} />
                  </div>
                  <RowControls index={i} length={config.featured.length} disabled={disabled}
                    onMove={(d) => update({ featured: move(config.featured, i, d) })}
                    onRemove={() => update({ featured: config.featured.filter((_, j) => j !== i) })} />
                </li>
              );
            })}
          </ul>
          {editable && config.featured.length < LANDING_LIMITS.featured && (
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-2">
                <form onSubmit={runPick} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
                    <input className={`${INPUT} pl-8`} value={pickQuery} onChange={(e) => setPickQuery(e.target.value)} placeholder="Find a document, topic or taxonomy term" />
                  </div>
                  <button className="rounded-lg border px-3 text-sm">{picking ? "…" : "Find"}</button>
                </form>
                {pickResults.length > 0 && (
                  <ul className="max-h-56 space-y-1 overflow-auto rounded-lg border border-gray-200 p-1 dark:border-gray-700">
                    {pickResults.map((r) => (
                      <li key={`${r.type}-${r.id}`}>
                        <button type="button" onClick={() => addFeatured(r)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800">
                          <Plus className="h-3.5 w-3.5 shrink-0 text-primary-600" />
                          <span className="truncate">{r.label}</span>
                          <span className="ml-auto shrink-0 text-xs text-gray-400">{TYPE_LABELS[r.type]}{r.detail ? ` · ${r.detail}` : ""}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input className={INPUT} placeholder="Link label" value={linkDraft.label} onChange={(e) => setLinkDraft((d) => ({ ...d, label: e.target.value }))} />
                <input className={INPUT} placeholder="https://…" value={linkDraft.url} onChange={(e) => setLinkDraft((d) => ({ ...d, url: e.target.value }))} />
                <button type="button" disabled={!linkDraft.label.trim() || !isHttpUrl(linkDraft.url.trim())}
                  onClick={() => { addFeatured({ type: "link", label: linkDraft.label.trim(), url: linkDraft.url.trim() }); setLinkDraft({ label: "", url: "" }); }}
                  className="shrink-0 rounded-lg border px-3 py-2 text-sm disabled:opacity-40">Add link</button>
              </div>
            </div>
          )}
        </section>

        <section className={SECTION}>
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Quick links</h3>
            <span className="text-xs text-gray-400">{config.quickLinks.length}/{LANDING_LIMITS.quickLinks}</span>
          </div>
          {config.quickLinks.map((l, i) => (
            <div key={i} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input className={INPUT} placeholder="Label" value={l.label} onChange={(e) => update({ quickLinks: config.quickLinks.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
              <input className={`${INPUT} ${l.url && !isHttpUrl(l.url) ? "border-red-400" : ""}`} placeholder="https://…" value={l.url} onChange={(e) => update({ quickLinks: config.quickLinks.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
              <select className={`${INPUT} sm:w-32`} value={l.icon} onChange={(e) => update({ quickLinks: config.quickLinks.map((x, j) => (j === i ? { ...x, icon: e.target.value } : x)) })}>
                {QUICK_LINK_ICONS.map((icon) => <option key={icon} value={icon}>{icon}</option>)}
              </select>
              <RowControls index={i} length={config.quickLinks.length} disabled={disabled}
                onMove={(d) => update({ quickLinks: move(config.quickLinks, i, d) })}
                onRemove={() => update({ quickLinks: config.quickLinks.filter((_, j) => j !== i) })} />
            </div>
          ))}
          {editable && config.quickLinks.length < LANDING_LIMITS.quickLinks && (
            <button type="button" onClick={() => update({ quickLinks: [...config.quickLinks, { label: "", url: "", icon: "link" }] })} className="flex items-center gap-1 text-sm text-primary-600"><Plus className="h-4 w-4" />Add quick link</button>
          )}
        </section>

        <section className={SECTION}>
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Announcements</h3>
            <span className="text-xs text-gray-400">{config.announcements.length}/{LANDING_LIMITS.announcements}</span>
          </div>
          {config.announcements.map((a, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
              <div className="flex gap-2">
                <input className={INPUT} placeholder="Title" value={a.title} maxLength={LANDING_LIMITS.announcementTitle} onChange={(e) => update({ announcements: config.announcements.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                <RowControls index={i} length={config.announcements.length} disabled={disabled}
                  onMove={(d) => update({ announcements: move(config.announcements, i, d) })}
                  onRemove={() => update({ announcements: config.announcements.filter((_, j) => j !== i) })} />
              </div>
              <textarea rows={2} className={INPUT} placeholder="Text (optional)" value={a.text || ""} maxLength={LANDING_LIMITS.announcementText} onChange={(e) => update({ announcements: config.announcements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                Show until (optional)
                <input type="date" className={`${INPUT} w-auto`} value={a.endDate || ""} onChange={(e) => update({ announcements: config.announcements.map((x, j) => (j === i ? { ...x, endDate: e.target.value || null } : x)) })} />
              </label>
            </div>
          ))}
          {editable && config.announcements.length < LANDING_LIMITS.announcements && (
            <button type="button" onClick={() => update({ announcements: [...config.announcements, { title: "", text: "", endDate: null }] })} className="flex items-center gap-1 text-sm text-primary-600"><Plus className="h-4 w-4" />Add announcement</button>
          )}
        </section>

        <section className={SECTION}>
          <h3 className="font-medium">Widgets</h3>
          <p className="text-xs text-gray-500">The search box sits in the header; the others appear below in this order.</p>
          <ul className="space-y-1.5">
            {config.widgets.map((w, i) => (
              <li key={w.id} className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-700">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={w.enabled} onChange={(e) => update({ widgets: config.widgets.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)) })} />
                  {LANDING_WIDGETS.find((d) => d.id === w.id)?.label || w.id}
                </label>
                <RowControls index={i} length={config.widgets.length} disabled={disabled} onMove={(d) => update({ widgets: move(config.widgets, i, d) })} />
              </li>
            ))}
          </ul>
        </section>
      </fieldset>

      {problem && editable && <p className="text-sm text-amber-700 dark:text-amber-400">{problem}</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {status && <p className="text-sm text-green-600">{status}</p>}

      {editable && (
        <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
          <button type="button" onClick={save} disabled={saving || !dirty || Boolean(problem)} className="flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save
          </button>
          <div className="flex items-center gap-2">
            <select className={`${INPUT} w-auto`} value={previewAs} onChange={(e) => setPreviewAs(e.target.value)} aria-label="Preview as">
              <option value="">Preview as me</option>
              {members.map((m) => <option key={m.userId} value={m.userId}>{m.name || m.email} ({ROLE_LABELS[m.role] || m.role})</option>)}
            </select>
            <button type="button" onClick={runPreview} disabled={previewing || Boolean(problem)} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
              {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}Preview
            </button>
          </div>
          {dirty && <span className="text-xs text-gray-500">Unsaved changes. Preview uses them before you save.</span>}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 overflow-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Home page preview">
          <div className="mx-auto max-w-6xl rounded-2xl bg-gray-50 p-4 shadow-xl dark:bg-gray-950">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-medium">Preview as {preview.who}{dirty ? " (unsaved changes)" : ""}</p>
              <button type="button" onClick={() => setPreview(null)} className={SMALL_BTN} aria-label="Close preview"><X className="h-4 w-4" /></button>
            </div>
            <LandingView orgId={orgId} data={preview.data} preview />
          </div>
        </div>
      )}
    </div>
  );
}
