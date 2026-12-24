"use client";

import { use, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { WatchProvider } from "@/components/discovery/Discovery";
import Layout from "@/components/layout/Layout";
import { SparkleIcon } from "@/components/layout/NavIcons";
import DepartmentEffectiveness from "@/components/recommendations/DepartmentEffectiveness";
import RecommendationCard from "@/components/recommendations/RecommendationCard";
import { FILE_TYPES, Select } from "@/components/repository/RepositoryFilters";
import { Pill } from "@/components/repository/DocumentParts";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { FEED_LIMIT, FILTERS, inFilter, pickedFrom, readFeedState, writeFeedState } from "@/lib/recommendationFeed.mjs";
import { corpusFilters } from "@/lib/search/corpusFilters.mjs";
import { cn } from "@/lib/utils";

const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";
const grid = "grid gap-4 md:grid-cols-2 xl:grid-cols-3";

// Same file types as the repository's filter.
function hasFileType(item, fileType) {
  if (!fileType) return true;
  const [filter] = corpusFilters({ fileType });
  if (filter.contentType) return item.contentType === filter.contentType;
  return filter.OR.some(({ filename }) => item.filename.toLowerCase().endsWith(filename.endsWith));
}

function Loading() {
  return (
    <div role="status" aria-label="Loading recommendations" className={grid}>
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${panel} h-[230px] animate-pulse space-y-4 p-[18px] motion-reduce:animate-none`}>
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-lg bg-gray-100 dark:bg-gray-700" />
            <div className="h-3 flex-1 rounded bg-gray-100 dark:bg-gray-700" />
          </div>
          <div className="h-3 rounded bg-gray-100 dark:bg-gray-700" />
          <div className="h-3 w-2/3 rounded bg-gray-100 dark:bg-gray-700" />
        </div>
      ))}
    </div>
  );
}

function Recommendations({ orgId }) {
  const toast = useToast();
  const api = `/api/org/${encodeURIComponent(orgId)}`;
  const [input, setInput] = useState("");
  const [state, setState] = useState({ view: "personal", query: "", departmentId: "", run: 0 });
  const [restored, setRestored] = useState(false);
  const [role, setRole] = useState(null);
  const [departments, setDepartments] = useState([]); // all, for the names' colours
  const [managed, setManaged] = useState(null); // those with a Department view; null until known
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [effectiveness, setEffectiveness] = useState({ data: null, failed: false });
  const [filter, setFilter] = useState("all");
  const [fileType, setFileType] = useState("");
  const [voting, setVoting] = useState(null);

  const { view, query, run } = state;
  const isDepartment = view === "department";
  const departmentId = !isDepartment || !managed ? "" : (managed.find((d) => d.id === state.departmentId) || managed[0])?.id || "";
  const canUseDepartment = role === "super_admin" || role === "dept_admin";
  const update = (patch) => setState((s) => ({ ...s, ...patch }));

  // The view lives in the URL, so Back from a document returns to it.
  const path = `/org/${orgId}/recommendations`;
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      const next = readFeedState(new URLSearchParams(window.location.search));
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
    const search = writeFeedState(state);
    if (search !== window.location.search.slice(1))
      window.history.replaceState(null, "", search ? `${path}?${search}` : path);
  }, [state, restored, path]);

  useEffect(() => {
    let live = true;
    const get = (url) => fetch(`${api}/${url}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    async function load() {
      const [settings, all] = await Promise.all([get("settings"), get("department")]);
      if (!live) return;
      const everything = Array.isArray(all) ? all : [];
      setDepartments(everything);
      // A department admin is only offered their own departments; the API
      // still checks that they administer the one they ask for.
      const mine = settings?.role === "dept_admin" ? await get("department?mine=1") : null;
      if (!live) return;
      setManaged(settings?.role === "super_admin" ? everything : Array.isArray(mine) ? mine : []);
      setRole(settings?.role || "none");
    }
    load();
    return () => { live = false; };
  }, [api]);

  useEffect(() => {
    if (!restored) return;
    if (isDepartment && !managed) return; // still finding out which departments
    setError("");
    setFilter("all");
    if (isDepartment && !departmentId) { setData({ recommendations: [] }); setBusy(false); return; }
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: String(FEED_LIMIT) });
    if (isDepartment) { params.set("mode", "department"); params.set("departmentId", departmentId); }
    else { params.set("feed", "1"); if (query) params.set("query", query); }
    setBusy(true);
    fetch(`${api}/recommendations?${params}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Couldn't load recommendations. Please try again.");
        return body;
      })
      .then((body) => { if (!controller.signal.aborted) { setData(body); setBusy(false); } })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(e.message);
        setBusy(false);
      });
    return () => controller.abort();
  }, [api, restored, isDepartment, managed, departmentId, query, run]);

  useEffect(() => {
    if (!departmentId) return;
    let live = true;
    setEffectiveness({ data: null, failed: false });
    fetch(`${api}/recommendations/effectiveness?departmentId=${encodeURIComponent(departmentId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body) => { if (live) setEffectiveness({ data: body, failed: false }); })
      .catch(() => { if (live) setEffectiveness({ data: null, failed: true }); });
    return () => { live = false; };
  }, [api, departmentId]);

  async function vote(item, value) {
    const put = (next) => setData((d) => d && { ...d, recommendations: d.recommendations.map((r) => (r.documentId === item.documentId ? { ...r, vote: next } : r)) });
    setVoting(item.documentId);
    put(value);
    try {
      const res = await fetch(`${api}/recommendations/feedback`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: item.documentId, vote: value }),
      });
      if (!res.ok) throw new Error();
    } catch {
      put(item.vote);
      toast.error("Your feedback wasn't saved. Please try again.");
    } finally {
      setVoting(null);
    }
  }

  const items = useMemo(() => data?.recommendations || [], [data]);
  const filters = FILTERS.filter(([key]) => key !== "saved" || items.some((i) => inFilter(i, "saved")));
  const visible = items.filter((i) => inFilter(i, filter) && hasFileType(i, fileType));
  const heading = isDepartment ? "Popular in this department" : query ? `Recommendations about “${query}”` : "Recommended for you";
  const linkClass = "font-semibold text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-primary-300";

  return (
    <Layout orgId={orgId}>
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 pt-10 md:flex-row md:items-center lg:pt-0">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Knowledge Recommendations</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Proactive knowledge based on your work, feedback, views and document relationships.
            </p>
          </div>
          {canUseDepartment ? (
            <div role="group" aria-label="Recommendations for" className="flex gap-0.5 self-start rounded-lg bg-gray-200/70 p-[3px] md:self-auto dark:bg-gray-900">
              {[["personal", "Personal"], ["department", "Department"]].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={view === key}
                  onClick={() => { setInput(""); update({ view: key, query: "" }); }}
                  className={cn(
                    "h-[34px] rounded-md px-4 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    view === key
                      ? "bg-white font-semibold text-primary-600 shadow-soft dark:bg-gray-700 dark:text-primary-300"
                      : "font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <form
          role="search"
          onSubmit={(e) => { e.preventDefault(); const text = input.trim(); setInput(text); setState((s) => ({ ...s, query: text, run: s.run + 1 })); }}
          className={`${panel} flex flex-wrap items-center gap-2.5 p-4`}
        >
          {isDepartment ? (
            managed?.length ? <Select label="Department" value={departmentId} onChange={(id) => update({ departmentId: id })} options={managed.map((d) => [d.id, d.name])} className="w-60 max-w-full" /> : null
          ) : (
            <div className="flex h-[42px] min-w-0 flex-1 basis-full items-center gap-2.5 rounded-lg border border-gray-300 bg-white px-3.5 focus-within:ring-2 focus-within:ring-ring sm:basis-64 dark:border-gray-600 dark:bg-gray-900">
              <Search className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
              <input
                type="search"
                aria-label="Find recommendations about a topic"
                placeholder="Optional: find recommendations about a topic"
                maxLength={500}
                value={input}
                onChange={(e) => { setInput(e.target.value); if (!e.target.value && query) update({ query: "" }); }}
                className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
              />
            </div>
          )}
          <Select label="File type" value={fileType} onChange={setFileType} all="All types" options={FILE_TYPES} className="w-[140px]" />
          {isDepartment ? null : (
            <button type="submit" className="h-[42px] rounded-lg bg-primary-600 px-[18px] text-sm font-semibold text-white hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Find</button>
          )}
        </form>

        {isDepartment && departmentId && !effectiveness.failed ? <DepartmentEffectiveness data={effectiveness.data} /> : null}

        {!isDepartment && !query && data?.sources && !busy ? (
          <div className="flex items-center gap-2.5 rounded-lg bg-primary-50 px-4 py-3 text-label text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">
            <SparkleIcon className="h-[15px] w-[15px] shrink-0" />
            <p className="flex-1">
              {pickedFrom(data.sources)}
              {data.aiUnavailable ? " Suggestions from your recent chats aren't available right now." : ""}
            </p>
            <button type="button" onClick={() => update({ run: run + 1 })} className="inline-flex items-center gap-1.5 rounded font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Refresh <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
            {error === "ORG_OPENAI_KEY_MISSING" ? (
              <>Finding recommendations by topic needs your organization’s OpenAI key, which a super admin can add in Org Settings.{" "}
                <button type="button" onClick={() => { setInput(""); update({ query: "" }); }} className="font-semibold underline">Show my recommendations instead</button></>
            ) : (
              <>{error} <button type="button" onClick={() => update({ run: run + 1 })} className="font-semibold underline">Try again</button></>
            )}
          </div>
        ) : null}

        {busy ? (
          <Loading />
        ) : items.length ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex min-w-0 items-center gap-2 text-section font-semibold text-gray-900 dark:text-gray-100">
                <span className="truncate">{heading}</span> <Pill tone="blue">{visible.length}</Pill>
              </h2>
              {isDepartment || query ? null : (
                <div role="group" aria-label="Reason" className="flex flex-wrap gap-1.5">
                  {filters.map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={filter === key}
                      onClick={() => setFilter(key)}
                      className={cn(
                        "rounded-full px-[11px] py-[5px] text-label focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        filter === key
                          ? "bg-primary-600 font-semibold text-white"
                          : "bg-gray-100 font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {visible.length ? (
              <ul className={grid}>
                {visible.map((item) => (
                  <RecommendationCard key={item.documentId} item={item} orgId={orgId} departments={departments} voting={voting === item.documentId} onVote={isDepartment ? null : vote} />
                ))}
              </ul>
            ) : (
              <p className={`${panel} px-6 py-10 text-center text-sm text-gray-500 dark:text-gray-400`}>
                None of these recommendations match.{" "}
                <button type="button" onClick={() => { setFilter("all"); setFileType(""); }} className={linkClass}>Show all</button>
              </p>
            )}
          </>
        ) : error ? null : (
          <div className={`${panel} px-6 py-14 text-center`}>
            <h2 className="text-section font-semibold text-gray-900 dark:text-gray-100">{query ? "Nothing found about this topic" : "No recommendations yet"}</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {isDepartment
                ? managed?.length ? "Nobody has opened this department's documents in the last 30 days." : "There is no department to show."
                : query ? "Try other words." : "They appear as you open documents, chat, and save searches."}
            </p>
            {query ? <button type="button" onClick={() => { setInput(""); update({ query: "" }); }} className={cn(linkClass, "mt-4 text-sm")}>Show my recommendations</button> : null}
          </div>
        )}
      </div>
    </Layout>
  );
}

// Layout has its own providers, but the page itself reports errors, and the
// cards share one list of followed documents.
export default function RecommendationsPage({ params }) {
  const { orgId } = use(params);
  return (
    <ToastProvider>
      <WatchProvider key={orgId} orgId={orgId}>
        <Recommendations orgId={orgId} />
      </WatchProvider>
    </ToastProvider>
  );
}
