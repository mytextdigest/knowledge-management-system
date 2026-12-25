"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Info, Loader2, RefreshCw } from "lucide-react";
import GraphHelpModal from "@/components/knowledge-graph/GraphHelpModal";
import { outlineButton, panel } from "@/components/knowledge-graph/graphNodes";
import GraphStart from "@/components/knowledge-graph/GraphStart";
import ProgressiveKnowledgeGraph from "@/components/knowledge-graph/ProgressiveKnowledgeGraph";
import Layout from "@/components/layout/Layout";
import { formatDay } from "@/components/repository/documentDisplay";
import { Select } from "@/components/repository/RepositoryFilters";
import { graphQuery, readGraphState, RELATIONSHIPS, writeGraphState } from "@/lib/knowledgeGraphView.mjs";
import { cn } from "@/lib/utils";

const CHECK_EVERY = 60000;
const SCOPES = [["org", "Org-wide"], ["department", "Dept-wise"]];

// When this browser last generated each graph; only used for the note on the page.
const generatedKey = (orgId, scope, departmentId) => `kms:graph-generated:${orgId}:${scope === "department" ? departmentId : "org"}`;
function readGenerated(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function saveGenerated(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* storage is off */ }
}
const formatTime = (value) => value && `${formatDay(value)}, ${new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

export default function KnowledgeGraphPage({ params }) {
  const { orgId } = use(params);
  const api = `/api/org/${encodeURIComponent(orgId)}`;
  const [state, setState] = useState(readGraphState(new URLSearchParams()));
  const [restored, setRestored] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const [lastGenerated, setLastGenerated] = useState(null);
  const [run, setRun] = useState(0);
  const [help, setHelp] = useState(false);
  const departmentRef = useRef(null);
  const focusDepartment = useRef(false);

  const { scope, departmentId, relationship, suggested, generated, start, node } = state;
  const needsDepartment = scope === "department" && !departmentId;
  const departmentName = scope === "department" ? departments.find((d) => d.id === departmentId)?.name : null;
  const query = graphQuery({ scope, departmentId, relationship, suggested, start });
  // A graph made for other filters is never shown under these ones.
  const data = generated && !needsDepartment && loaded?.query === query ? loaded : null;
  // Another scope or filter is another graph, so what was selected no longer applies.
  const update = useCallback((patch) => setState((s) => ({ ...s, start: "", node: "", ...patch })), []);
  const select = useCallback((next) => setState((s) => ({ ...s, node: next.id })), []);

  // The view lives in the URL, so Back from a document returns to the same graph.
  const path = `/org/${orgId}/knowledge-graph`;
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      setState(readGraphState(new URLSearchParams(window.location.search)));
      setRestored(true);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [path]);
  useEffect(() => {
    if (!restored || window.location.pathname !== path) return;
    const search = writeGraphState(state);
    window.history.replaceState(window.history.state, "", search ? `${path}?${search}` : path);
  }, [state, restored, path]);

  // Same list the sidebar shows. The graph itself only holds documents the
  // viewer can open, so a department's name never exposes its content.
  useEffect(() => {
    let live = true;
    fetch(`${api}/department`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => live && setDepartments(Array.isArray(rows) ? rows : []))
      .catch(() => {});
    return () => { live = false; };
  }, [api]);

  useEffect(() => {
    if (!restored || needsDepartment) return;
    setLastGenerated(readGenerated(generatedKey(orgId, scope, departmentId)));
  }, [restored, needsDepartment, orgId, scope, departmentId]);

  // What there is to map; the counts are only a guide, so a failure stays quiet.
  useEffect(() => {
    if (!restored || generated || needsDepartment) return undefined;
    const controller = new AbortController();
    setSummary(null);
    fetch(`${api}/knowledge-graph?summary=1${departmentId ? `&departmentId=${encodeURIComponent(departmentId)}` : ""}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => !controller.signal.aborted && setSummary(json))
      .catch(() => {});
    return () => controller.abort();
  }, [api, restored, generated, needsDepartment, departmentId]);

  useEffect(() => {
    if (!restored || !generated || needsDepartment) {
      setBusy(false);
      setError("");
      return undefined;
    }
    const controller = new AbortController();
    setBusy(true);
    setError("");
    fetch(`${api}/knowledge-graph?${query}`, { signal: controller.signal })
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(json.error || "The graph couldn't be generated.");
        if (controller.signal.aborted) return;
        const now = new Date().toISOString();
        const nodes = json.nodes || [];
        setLoaded({ ...json, query, nodes, edges: json.edges || [], at: now, start });
        setChanged(false);
        setLastGenerated(now);
        saveGenerated(generatedKey(orgId, scope, departmentId), now);
        setState((s) => (nodes.some((n) => n.id === s.node) ? s : { ...s, node: nodes.some((n) => n.id === start) ? start : "" }));
      })
      .catch((e) => !controller.signal.aborted && setError(e.message || "The graph couldn't be generated."))
      .finally(() => !controller.signal.aborted && setBusy(false));
    return () => controller.abort();
  }, [api, orgId, restored, generated, needsDepartment, scope, departmentId, start, query, run]);

  // Offer to regenerate when knowledge was added; only while someone is looking.
  const version = data?.sourceVersion;
  useEffect(() => {
    if (!version || changed) return undefined;
    const id = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const response = await fetch(`${api}/knowledge-graph?meta=1`);
        const json = response.ok ? await response.json() : {};
        if (json.sourceVersion && json.sourceVersion !== version) setChanged(true);
      } catch {
        // Best effort: the graph on screen keeps working.
      }
    }, CHECK_EVERY);
    return () => window.clearInterval(id);
  }, [api, version, changed]);

  const chooseDepartment = () => {
    focusDepartment.current = true;
    if (scope === "department") departmentRef.current?.querySelector("select")?.focus();
    else update({ scope: "department", departmentId: "" });
  };
  useEffect(() => {
    if (scope !== "department" || !focusDepartment.current) return;
    focusDepartment.current = false;
    departmentRef.current?.querySelector("select")?.focus();
  }, [scope]);

  const regenerate = () => setRun((n) => n + 1);
  const startLabel = data?.start ? data.nodes.find((n) => n.id === data.start)?.label : null;
  const footer = data ? [
    departmentName || "Org-wide",
    data.truncated ? `the ${data.nodes.length} best connected of ${data.totalNodes} items; choose a department or explore from a node to see others` : null,
    `generated ${formatTime(data.at)}`,
  ].filter(Boolean).join(" · ") : "";

  return (
    <Layout orgId={orgId}>
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 pt-10 md:flex-row md:items-center lg:pt-0">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Organisational Knowledge Graph</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Generate a readable map of connected knowledge, then inspect a node before opening it.</p>
          </div>
          <button type="button" onClick={() => setHelp(true)} className={cn(outlineButton, "self-start md:self-auto")}><Info className="h-4 w-4" aria-hidden /> How it works</button>
        </div>

        <div className={cn(panel, "flex flex-wrap items-center gap-3 p-3")}>
          <div role="group" aria-label="What to map" className="inline-flex gap-0.5 rounded-lg bg-gray-100 p-[3px] dark:bg-gray-900">
            {SCOPES.map(([key, text]) => (
              <button
                key={key}
                type="button"
                aria-pressed={scope === key}
                onClick={() => scope !== key && update({ scope: key, departmentId: "" })}
                className={cn("h-8 rounded-md px-3.5 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", scope === key ? "bg-white font-semibold text-primary-600 shadow-soft dark:bg-gray-700 dark:text-primary-300" : "font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200")}
              >
                {text}
              </button>
            ))}
          </div>
          {scope === "department" ? (
            <div ref={departmentRef} className="w-full sm:w-[200px]">
              <Select label="Department" all={departments.length ? "Choose a department" : "No departments yet"} value={departmentId} onChange={(id) => update({ departmentId: id })} options={departments.map((d) => [d.id, d.name])} className="w-full" />
            </div>
          ) : null}
          <div className="flex flex-1 flex-wrap items-center gap-3 sm:justify-end">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
              <input type="checkbox" checked={suggested} onChange={(e) => update({ suggested: e.target.checked })} className="h-4 w-4 rounded border-gray-300 accent-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              Show suggested links
            </label>
            <Select label="Relationship" all="All relationships" value={relationship} onChange={(value) => update({ relationship: value })} options={RELATIONSHIPS} className="w-full sm:w-[200px]" />
          </div>
        </div>

        {changed && data ? (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
            Knowledge has been added since this graph was generated.
            <button type="button" onClick={regenerate} className="inline-flex items-center gap-1.5 font-semibold underline"><RefreshCw className="h-3.5 w-3.5" aria-hidden /> Regenerate</button>
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
            {error} <button type="button" onClick={regenerate} className="font-semibold underline">Try again</button>
          </div>
        ) : null}
        {data?.start ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
            <button type="button" onClick={() => update({})} className="inline-flex items-center gap-1.5 font-semibold text-primary-600 hover:underline dark:text-primary-300"><ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Whole graph</button>
            {startLabel ? <span>Within two steps of <span className="font-medium text-gray-900 dark:text-gray-100">{startLabel}</span></span> : null}
          </p>
        ) : null}

        {!generated || needsDepartment ? (
          <GraphStart
            summary={summary}
            needsDepartment={needsDepartment}
            departmentName={departmentName}
            lastGenerated={formatTime(lastGenerated)}
            onGenerate={() => setState((s) => ({ ...s, generated: true }))}
            onChooseDepartment={chooseDepartment}
          />
        ) : !data ? (
          error ? null : (
            <div role="status" className={cn(panel, "flex min-h-[640px] flex-col items-center justify-center gap-3 text-sm text-gray-500 dark:text-gray-400")}>
              <Loader2 className="h-6 w-6 animate-spin text-primary-600 dark:text-primary-300" aria-hidden /> Drawing the graph…
            </div>
          )
        ) : data.nodes.length ? (
          <ProgressiveKnowledgeGraph
            key={query}
            orgId={orgId}
            data={data}
            selectedId={node}
            startId={data.start || null}
            busy={busy}
            onSelect={select}
            onExplore={(from) => update({ start: from.id, node: from.id })}
            onRegenerate={regenerate}
            footer={footer}
          />
        ) : (
          <div className={cn(panel, "p-10 text-center text-sm text-gray-500 dark:text-gray-400")}>
            {data.start ? "That item is no longer in this graph." : relationship ? "Nothing here is connected in this way yet." : "There is nothing you can open to map here yet."}
            {relationship ? <> <button type="button" onClick={() => update({ relationship: "" })} className="font-semibold text-primary-600 hover:underline dark:text-primary-300">Show all relationships</button></> : null}
          </div>
        )}
      </div>
      <GraphHelpModal isOpen={help} onClose={() => setHelp(false)} />
    </Layout>
  );
}
