"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowRight } from "lucide-react";
import Layout from "@/components/layout/Layout";
import { useRun } from "@/components/discovery/Discovery";
import SearchPanel from "@/components/search/SearchPanel";
import SearchResults, { panel, ResultsLoading } from "@/components/search/SearchResults";
import SearchStart from "@/components/search/SearchStart";
import CorpusFilterInputs from "@/components/taxonomy/CorpusFilterInputs";
import FacetPanel from "@/components/taxonomy/FacetPanel";
import { readSearchState, writeSearchState } from "@/lib/search/pageState.mjs";

const START = { query: "", mode: "hybrid", scope: "organization", filters: {}, facets: {} };

export default function SearchPage({ params }) {
  const { orgId } = use(params);
  const { data: session } = useSession();
  const userId = session?.user?.id || null;
  const runSaved = useRun(orgId);

  const [input, setInput] = useState("");
  // What is being searched; `run` changes when the same search is asked for again.
  const [state, setState] = useState({ ...START, run: 0 });
  const { query, mode, scope, filters, facets: selected } = state;
  const update = (patch) => setState((s) => ({ ...s, ...patch }));
  const [restored, setRestored] = useState(false);

  const [facets, setFacets] = useState([]);
  const [results, setResults] = useState([]);
  const [searchEventId, setSearchEventId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [shortcuts, setShortcuts] = useState({ recent: null, suggestions: [] });
  const [saved, setSaved] = useState(null);
  const request = useRef(0);

  // The search lives in the URL (?q=…): Home's search box and topics link
  // here with it, and Back from a document returns to the same results.
  const path = `/org/${orgId}/search`;
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      const next = readSearchState(new URLSearchParams(window.location.search));
      setInput(next.query);
      setState((s) => ({ ...next, run: s.run }));
      setRestored(true);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [path]);

  useEffect(() => {
    if (!restored || window.location.pathname !== path) return;
    const search = writeSearchState(state);
    if (search !== window.location.search.slice(1))
      window.history.replaceState(null, "", search ? `${path}?${search}` : path);
  }, [state, restored, path]);

  useEffect(() => {
    fetch(`/api/org/${encodeURIComponent(orgId)}/department`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setDepartments(Array.isArray(rows) ? rows : []))
      .catch(() => setDepartments([]));
  }, [orgId]);

  const idle = restored && !query;
  useEffect(() => {
    if (!idle) return;
    let live = true;
    const get = (url) => fetch(`/api/org/${encodeURIComponent(orgId)}/${url}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    get("search/shortcuts").then((data) => { if (live) setShortcuts({ recent: data?.recent || [], suggestions: data?.suggestions || [] }); });
    get("saved-searches").then((data) => { if (live) setSaved(Array.isArray(data) ? data : []); });
    return () => { live = false; };
  }, [idle, orgId]);

  useEffect(() => {
    const id = ++request.current;
    setError("");
    if (!state.query) {
      setBusy(false);
      setResults([]);
      setFacets([]);
      setSearchEventId(null);
      return;
    }
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      try {
        const res = await fetch(`/api/org/${orgId}/search`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: state.query,
            mode: state.mode,
            scope: state.filters.departmentId ? "department" : state.scope,
            departmentId: state.filters.departmentId || undefined,
            filters: state.filters,
            facetSelections: state.facets,
          }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Search didn't work. Please try again.");
        if (id !== request.current) return;
        setResults(data.results || []);
        setFacets(data.facets || []);
        setSearchEventId(data.searchEventId || null);
      } catch (e) {
        if (id !== request.current || controller.signal.aborted) return;
        setError(e.message);
        setResults([]);
      } finally {
        if (id === request.current && !controller.signal.aborted) setBusy(false);
      }
    }
    load();
    return () => controller.abort();
  }, [orgId, state]);

  function startSearch(text) {
    if (!text) return;
    setInput(text);
    setState((s) => ({ ...s, query: text, run: s.run + 1 }));
  }

  // D-4 click telemetry (CTR@k): fire-and-forget, never blocks navigation.
  function recordClick(documentId, rank) {
    if (!searchEventId || !documentId) return;
    fetch(`/api/org/${orgId}/search/click`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ searchEventId, documentId, rank }),
      keepalive: true,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        // The document page adds its reading time to this click (E30.3 dwell).
        if (data?.clickId) {
          try { sessionStorage.setItem(`kms.searchClick.${documentId}`, data.clickId); } catch {}
        }
      })
      .catch(() => {});
  }

  const reset = () => update({ filters: {}, facets: {} });
  const narrowed = Object.values(filters).some(Boolean) || Object.keys(selected).length > 0;

  return (
    <Layout orgId={orgId}>
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 pt-10 md:flex-row md:items-center lg:pt-0">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Knowledge Search</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Hybrid keyword, semantic and taxonomy search across the knowledge you can access.
            </p>
          </div>
          <Link href={`/org/${orgId}/repository`} className="inline-flex h-[42px] items-center gap-2 self-start whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:self-auto dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700">
            <ArrowRight className="h-4 w-4" aria-hidden /> Browse repository
          </Link>
        </div>

        <SearchPanel
          input={input}
          onInputChange={(text) => { setInput(text); if (!text) update({ query: "" }); }}
          onSubmit={startSearch}
          scope={filters.departmentId ? "department" : scope}
          onScopeChange={(value) => update({ scope: value })}
          scopeLocked={Boolean(filters.departmentId)}
          mode={mode}
          onModeChange={(value) => update({ mode: value })}
        />
        <CorpusFilterInputs
          value={filters}
          onChange={(value) => update({ filters: value })}
          onReset={reset}
          facetCount={Object.keys(selected).length}
          userId={userId}
          departments={departments}
        />
        <FacetPanel orgId={orgId} facets={facets} selected={selected} onChange={(value) => update({ facets: value })} />

        {error ? (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
            {error === "ORG_OPENAI_KEY_MISSING" ? (
              <>
                {mode === "semantic" ? "Semantic" : "Hybrid"} search needs your organization’s OpenAI key, which a super admin can add in Org Settings.{" "}
                <button type="button" onClick={() => update({ mode: "keyword" })} className="font-semibold underline">Use keyword search instead</button>
              </>
            ) : error}
          </div>
        ) : null}

        {!restored ? null : !query ? (
          <SearchStart
            suggestions={shortcuts.suggestions}
            recent={shortcuts.recent}
            saved={saved}
            departments={departments}
            onSearch={startSearch}
            onRunSaved={(id) => runSaved(id).catch((e) => setError(e.message))}
          />
        ) : busy ? (
          <ResultsLoading />
        ) : results.length ? (
          <SearchResults results={results} query={query} departments={departments} onOpen={recordClick} />
        ) : error ? null : (
          <div className={`${panel} px-6 py-14 text-center`}>
            <h2 className="text-section font-semibold text-gray-900 dark:text-gray-100">No matching results</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {narrowed ? "Try other words, or fewer filters." : mode === "keyword" ? "Try other words, or Hybrid mode to include matches by meaning." : "Try other words, or a wider search scope."}
            </p>
            {narrowed ? <button type="button" onClick={reset} className="mt-4 text-sm font-semibold text-primary-600 hover:underline dark:text-primary-300">Clear filters</button> : null}
          </div>
        )}
      </div>
    </Layout>
  );
}
