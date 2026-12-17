"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { FileText, Search } from "lucide-react";
import Layout from "@/components/layout/Layout";
import CorpusFilterInputs from "@/components/taxonomy/CorpusFilterInputs";
import FacetPanel from "@/components/taxonomy/FacetPanel";

const FIELD_CLASS =
  "rounded-md border border-gray-300 bg-white p-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";
const PANEL =
  "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";

export default function SearchPage({ params }) {
  const { orgId } = use(params);
  const { data: session } = useSession();
  const userId = session?.user?.id || null;

  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [scope, setScope] = useState("organization");
  const [filters, setFilters] = useState({});
  const [selected, setSelected] = useState({});
  const [facets, setFacets] = useState([]);
  const [results, setResults] = useState([]);
  const [searchEventId, setSearchEventId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  // EKP E1 (F1-M2): Home's search box, trending topics and featured topics
  // link here with ?q=; run that search on arrival.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")?.trim();
    if (q) {
      setInput(q);
      setQuery(q);
    }
  }, []);

  useEffect(() => {
    if (!orgId) return;
    fetch(`/api/org/${encodeURIComponent(orgId)}/department`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setDepartments(Array.isArray(rows) ? rows : []))
      .catch(() => setDepartments([]));
  }, [orgId]);

  useEffect(() => {
    if (!query) return;
    const id = ++request.current;
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      setError("");
      try {
        const res = await fetch(`/api/org/${orgId}/search`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query,
            scope: filters.departmentId ? "department" : scope,
            departmentId: filters.departmentId || undefined,
            filters,
            facetSelections: selected,
          }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Search failed");
        if (id === request.current) {
          setResults(data.results || []);
          setFacets(data.facets || []);
          setSearchEventId(data.searchEventId || null);
        }
      } catch (e) {
        if (id === request.current && !controller.signal.aborted) {
          setError(e.message);
          setResults([]);
        }
      } finally {
        if (id === request.current && !controller.signal.aborted)
          setBusy(false);
      }
    }
    load();
    return () => controller.abort();
  }, [orgId, query, scope, selected, revision, filters]);

  // D-4 click telemetry (CTR@k): fire-and-forget, never blocks navigation.
  function recordClick(documentId, rank) {
    if (!searchEventId || !documentId) return;
    fetch(`/api/org/${orgId}/search/click`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ searchEventId, documentId, rank }),
      keepalive: true,
    }).catch(() => {});
  }

  return (
    <Layout orgId={orgId}>
      <main className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Knowledge Search
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Hybrid keyword, semantic and taxonomy search across the knowledge
            you can access. Narrow results with filters and taxonomy facets.{" "}
            <Link
              className="text-blue-600 hover:underline dark:text-blue-400"
              href={`/org/${orgId}/repository`}
            >
              Browse the repository instead
            </Link>
          </p>
        </div>

        <form
          className={`${PANEL} flex flex-wrap gap-2 p-4`}
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) {
              setQuery(input.trim());
              setRevision((v) => v + 1);
            }
          }}
        >
          <div className="relative min-w-[16rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              aria-label="Search query"
              placeholder="Ask or search, e.g. transformer maintenance"
              required
              className={`${FIELD_CLASS} w-full pl-9`}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </div>
          <select
            aria-label="Search scope"
            className={FIELD_CLASS}
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            disabled={!!filters.departmentId}
          >
            <option value="organization">Organization</option>
            <option value="department">My departments</option>
            <option value="personal">Personal</option>
          </select>
          <button
            type="submit"
            className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
          >
            Search
          </button>
        </form>

        <CorpusFilterInputs
          value={filters}
          onChange={setFilters}
          userId={userId}
          departments={departments}
          extended
        />
        <FacetPanel
          orgId={orgId}
          facets={facets}
          selected={selected}
          onChange={setSelected}
        />

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300"
          >
            {error}
          </div>
        ) : null}

        {busy ? (
          <div
            role="status"
            className={`${PANEL} p-6 text-sm text-gray-500 dark:text-gray-400`}
          >
            Searching…
          </div>
        ) : !query ? (
          <div
            className={`${PANEL} p-8 text-center text-sm text-gray-500 dark:text-gray-400`}
          >
            Enter a search to see results and facet counts.
          </div>
        ) : !error && !results.length ? (
          <div className={`${PANEL} p-8 text-center`}>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              No matching results
            </h2>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Try other words, or clear some filters and facets.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {results.map((r, i) => {
              const href =
                r.viewerUrl ||
                (r.documentId ? `/document?id=${r.documentId}` : null);
              return (
                <article
                  key={`${r.chunkId || r.documentId}-${i}`}
                  className={`${PANEL} p-4`}
                >
                  <div className="flex items-start gap-3">
                    <FileText className="mt-0.5 h-5 w-5 shrink-0 text-gray-400" />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-semibold text-gray-900 dark:text-gray-100">
                        {r.filename}
                        {r.locator ? (
                          <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
                            {r.locator}
                          </span>
                        ) : null}
                      </h2>
                      <p className="mt-1 line-clamp-3 text-sm text-gray-600 dark:text-gray-300">
                        {r.text || r.summary}
                      </p>
                      {href ? (
                        <Link
                          className="mt-2 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                          href={href}
                          onClick={() => recordClick(r.documentId, i + 1)}
                        >
                          Open document
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </Layout>
  );
}
