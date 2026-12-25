"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Info, Search, TrendingUp, X } from "lucide-react";
import Layout from "@/components/layout/Layout";
import ExpertCard from "@/components/experts/ExpertCard";
import ExpertScoreModal from "@/components/experts/ExpertScoreModal";
import { Select } from "@/components/repository/RepositoryFilters";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { EXPERT_SORTS, exampleTopics, readExpertsState, sortPeople, writeExpertsState } from "@/lib/experts/people.mjs";

const START = { query: "", topicId: "", departmentId: "", sort: "score" };
const PAGE = 20;
const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";

function Loading() {
  return (
    <div role="status" aria-label="Finding experts" className="space-y-4">
      {[0, 1].map((i) => (
        <div key={i} className={`${panel} flex animate-pulse flex-col gap-6 p-5 motion-reduce:animate-none lg:flex-row`}>
          <div className="w-full space-y-4 lg:w-72">
            <div className="h-11 w-11 rounded-full bg-gray-100 dark:bg-gray-700" />
            <div className="h-3 w-2/3 rounded bg-gray-100 dark:bg-gray-700" />
            <div className="h-3 w-full rounded bg-gray-100 dark:bg-gray-700" />
          </div>
          <div className="flex-1 space-y-5 pt-2">
            {[0, 1, 2].map((j) => <div key={j} className="h-3 rounded bg-gray-100 dark:bg-gray-700" />)}
          </div>
        </div>
      ))}
    </div>
  );
}

function Experts({ orgId }) {
  const toast = useToast();
  const [input, setInput] = useState("");
  // `run` changes when the list must be fetched again without a new search.
  const [state, setState] = useState({ ...START, run: 0 });
  const { query, topicId, departmentId, sort, run } = state;
  const [restored, setRestored] = useState(false);
  const [people, setPeople] = useState(null); // null until the first answer
  const [viewerUserId, setViewerUserId] = useState(null);
  const [truncated, setTruncated] = useState(false);
  const [examples, setExamples] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [updating, setUpdating] = useState(null); // the person being confirmed or dismissed
  const [explaining, setExplaining] = useState(null);
  const [shown, setShown] = useState(PAGE);
  const lastSearch = useRef(null);

  // The search lives in the URL: the discovery hub links here with ?topicId=,
  // and Back from a topic returns to the same list.
  const path = `/org/${orgId}/experts`;
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      const next = readExpertsState(new URLSearchParams(window.location.search));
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
    const search = writeExpertsState(state);
    if (search !== window.location.search.slice(1))
      window.history.replaceState(null, "", search ? `${path}?${search}` : path);
  }, [state, restored, path]);

  useEffect(() => {
    fetch(`/api/org/${encodeURIComponent(orgId)}/department`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setDepartments(Array.isArray(rows) ? rows : []))
      .catch(() => setDepartments([]));
  }, [orgId]);

  useEffect(() => {
    if (!restored) return;
    const controller = new AbortController();
    // After a confirmation the same list is refreshed in place, not replaced by the loading state.
    const search = JSON.stringify([orgId, query, topicId, departmentId]);
    const refresh = lastSearch.current === search;
    lastSearch.current = search;
    if (!refresh) { setBusy(true); setShown(PAGE); }
    setError("");
    const params = new URLSearchParams({ groupBy: "person" });
    if (query) params.set("q", query);
    if (topicId) params.set("topicId", topicId);
    if (departmentId) params.set("departmentId", departmentId);
    fetch(`/api/org/${encodeURIComponent(orgId)}/context/experts?${params}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Couldn't load experts. Please try again.");
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setPeople(data.people);
        setViewerUserId(data.viewerUserId);
        setTruncated(data.truncated);
        if (!query && !topicId && !departmentId) setExamples(exampleTopics(data.people));
        setBusy(false);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        lastSearch.current = null;
        setError(e.message);
        setPeople([]);
        setBusy(false);
      });
    return () => controller.abort();
  }, [orgId, restored, query, topicId, departmentId, run]);

  const update = (patch) => setState((s) => ({ ...s, ...patch }));
  function search(text) {
    setInput(text);
    setState((s) => ({ ...s, query: text, topicId: "", run: s.run + 1 }));
  }

  async function updateExpertise(person, topics, source) {
    setUpdating(person.id);
    let failed = 0;
    let reason = "";
    for (const topic of topics) {
      try {
        const res = await fetch(`/api/org/${encodeURIComponent(orgId)}/context/experts/${encodeURIComponent(topic.topicId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source, userId: person.id }),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
      } catch (e) {
        failed += 1;
        reason = e.message || "Please try again.";
      }
    }
    setUpdating(null);
    if (failed) toast.error(topics.length > 1 ? `${failed} of ${topics.length} topics couldn't be updated. ${reason}` : `Couldn't update this topic. ${reason}`);
    update({ run: run + 1 });
  }

  const sorted = useMemo(() => sortPeople(people || [], sort), [people, sort]);
  const topicCount = useMemo(() => new Set(sorted.flatMap((p) => p.topics.map((t) => t.topicId))).size, [sorted]);
  const best = Math.max(0, ...sorted.map((p) => p.score));
  const narrowed = Boolean(query || topicId || departmentId);
  const topicName = topicId ? sorted[0]?.topics.find((t) => t.topicId === topicId)?.topic : null;
  const clear = () => { setInput(""); update({ query: "", topicId: "", departmentId: "" }); };

  return (
    <Layout orgId={orgId}>
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 pt-10 md:flex-row md:items-center lg:pt-0">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Experts</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Find who knows about a topic across the knowledge you can access.
            </p>
          </div>
          <Link href={`/org/${orgId}/topics/trend`} className="inline-flex h-[42px] items-center gap-2 self-start whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:self-auto dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700">
            <TrendingUp className="h-4 w-4" aria-hidden /> Topic Evolution
          </Link>
        </div>

        <form role="search" onSubmit={(e) => { e.preventDefault(); search(input.trim()); }} className={`${panel} space-y-3.5 p-4`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-[42px] min-w-0 flex-1 basis-full items-center gap-2.5 rounded-lg border border-gray-300 bg-white px-3.5 focus-within:ring-2 focus-within:ring-ring sm:basis-64 dark:border-gray-600 dark:bg-gray-900">
              <Search className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
              <input
                type="search"
                aria-label="Search experts by topic"
                placeholder="Who knows about onboarding, security, Q1 budget…"
                maxLength={500}
                value={input}
                onChange={(e) => { setInput(e.target.value); if (!e.target.value && query) update({ query: "" }); }}
                className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
              />
            </div>
            <Select label="Department" value={departmentId} onChange={(value) => update({ departmentId: value })} all="All departments" options={departments.map((d) => [d.id, d.name])} className="w-[170px]" />
            <button type="submit" className="inline-flex h-[42px] items-center gap-2 rounded-lg bg-primary-600 px-[18px] text-sm font-semibold text-white hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              <Search className="h-4 w-4" aria-hidden /> Search
            </button>
          </div>
          {topicId ? (
            <button type="button" onClick={() => update({ topicId: "" })} title="Show all topics" className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary-50 px-[11px] py-[5px] text-label font-medium text-primary-600 hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-primary-900/40 dark:text-primary-300">
              <span className="truncate">{topicName ? `Topic: ${topicName}` : "One topic only"}</span> <X className="h-3 w-3 shrink-0" aria-hidden /><span className="sr-only">(show all topics)</span>
            </button>
          ) : examples.length ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-overline uppercase text-(--overline)">Try</span>
              {examples.map((name) => (
                <button key={name} type="button" onClick={() => search(name)} title={name} className="max-w-60 truncate rounded-full bg-gray-100 px-[11px] py-[5px] text-label font-medium text-gray-700 hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600">
                  {name}
                </button>
              ))}
            </div>
          ) : null}
        </form>

        {error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
            {error}{" "}
            <button type="button" onClick={() => update({ run: run + 1 })} className="font-semibold underline">Try again</button>
          </div>
        ) : null}

        {busy ? (
          <Loading />
        ) : sorted.length ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
                <span className="mr-1 text-section font-semibold text-gray-900 dark:text-gray-100">{sorted.length} expert{sorted.length === 1 ? "" : "s"}</span>{" "}
                across {topicCount} topic{topicCount === 1 ? "" : "s"}{truncated ? " (highest scores only: search to find others)" : ""}
              </p>
              <label className="relative inline-flex items-center gap-1.5 text-label text-gray-500 dark:text-gray-400">
                Sort by
                <select value={sort} onChange={(e) => update({ sort: e.target.value })} className="cursor-pointer appearance-none rounded bg-transparent py-1 pr-5 font-semibold text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-gray-100 dark:[&>option]:bg-gray-800">
                  {EXPERT_SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-0 h-[13px] w-[13px]" aria-hidden />
              </label>
            </div>
            <ul className="space-y-4">
              {sorted.slice(0, shown).map((person) => (
                <ExpertCard
                  key={person.id}
                  person={person}
                  orgId={orgId}
                  departments={departments}
                  best={best}
                  own={person.id === viewerUserId}
                  busy={updating === person.id}
                  onUpdate={updateExpertise}
                  onExplain={setExplaining}
                />
              ))}
            </ul>
            {sorted.length > shown ? (
              <button type="button" onClick={() => setShown(shown + PAGE)} className="mx-auto block rounded text-sm font-semibold text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-primary-300">
                Show more experts
              </button>
            ) : null}
            <p className="flex items-start gap-2.5 rounded-lg bg-primary-50 px-4 py-3 text-label text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">
              <Info className="mt-0.5 h-[15px] w-[15px] shrink-0" aria-hidden />
              Scores come from the documents people upload, read, ask about and are cited for, and the lessons they publish. Confirming an expert raises their score for everyone in the org.
            </p>
          </>
        ) : error ? null : (
          <div className={`${panel} px-6 py-14 text-center`}>
            <h2 className="text-section font-semibold text-gray-900 dark:text-gray-100">{narrowed ? "No matching experts" : "No experts yet"}</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {narrowed ? "Try other words, or all departments." : "People appear here once they upload, read or discuss documents you can access."}
            </p>
            {narrowed ? <button type="button" onClick={clear} className="mt-4 text-sm font-semibold text-primary-600 hover:underline dark:text-primary-300">Show all experts</button> : null}
          </div>
        )}
      </div>
      <ExpertScoreModal key={explaining?.id} person={explaining} onClose={() => setExplaining(null)} />
    </Layout>
  );
}

// Layout has its own provider, but the page itself reports errors too.
export default function ExpertsPage({ params }) {
  const { orgId } = use(params);
  return <ToastProvider><Experts orgId={orgId} /></ToastProvider>;
}
