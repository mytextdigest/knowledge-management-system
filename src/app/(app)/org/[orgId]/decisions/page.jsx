"use client";

import { use, useCallback, useEffect, useState } from "react";
import { ChevronDown, Download, Loader2, Plus, Search } from "lucide-react";
import DecisionDetailModal from "@/components/decisions/DecisionDetailModal";
import DecisionReviewQueue from "@/components/decisions/DecisionReviewQueue";
import DecisionRow from "@/components/decisions/DecisionRow";
import DecisionStats from "@/components/decisions/DecisionStats";
import LogDecisionModal from "@/components/decisions/LogDecisionModal";
import Layout from "@/components/layout/Layout";
import LessonFormModal from "@/components/lessons/LessonFormModal";
import { Pill } from "@/components/repository/DocumentParts";
import { tone } from "@/components/repository/documentDisplay";
import { Pagination } from "@/components/repository/ListingControls";
import { controlClass, Select } from "@/components/repository/RepositoryFilters";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { isReviewQueue, listTotal, PAGE_SIZE, readDecisionState, STATUS_STYLE, writeDecisionState } from "@/lib/decisionList.mjs";
import { DECISIONS_REVIEWED_EVENT, STATUS_LABELS } from "@/lib/decisionStatus";
import { cn } from "@/lib/utils";

const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";
const linkClass = "font-semibold text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-primary-300";

function Loading() {
  return (
    <div role="status" aria-label="Loading decisions">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex animate-pulse gap-4 border-t border-gray-200 p-5 motion-reduce:animate-none dark:border-gray-700">
          <div className="h-10 w-10 shrink-0 rounded-lg bg-gray-100 dark:bg-gray-700" />
          <div className="flex-1 space-y-3">
            <div className="h-4 w-2/3 rounded bg-gray-100 dark:bg-gray-700" />
            <div className="h-3 rounded bg-gray-100 dark:bg-gray-700" />
            <div className="h-3 w-1/3 rounded bg-gray-100 dark:bg-gray-700" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Decisions({ orgId }) {
  const toast = useToast();
  const api = `/api/org/${encodeURIComponent(orgId)}`;
  const [input, setInput] = useState("");
  const [state, setState] = useState(readDecisionState(new URLSearchParams()));
  const [restored, setRestored] = useState(false);
  const [run, setRun] = useState(0);
  const [places, setPlaces] = useState({ all: [], mine: [], projects: [] }); // mine: null for super admins, who get all;
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [logging, setLogging] = useState(false);
  const [lessonFor, setLessonFor] = useState(null); // { decision, lesson }
  const [savingLesson, setSavingLesson] = useState(false);

  const { query, departmentId, projectId, status, sort, page, decisionId } = state;
  const update = useCallback((patch) => setState((s) => ({ ...s, page: 1, ...patch })), []);
  const reload = () => setRun((n) => n + 1);

  // The view lives in the URL, so Back from a document returns to it and a
  // decision can be linked to.
  const path = `/org/${orgId}/decisions`;
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      const next = readDecisionState(new URLSearchParams(window.location.search));
      setInput(next.query);
      setState(next);
      setRestored(true);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [path]);

  useEffect(() => {
    if (!restored || window.location.pathname !== path) return;
    const search = writeDecisionState(state);
    if (search !== window.location.search.slice(1))
      window.history.replaceState(null, "", search ? `${path}?${search}` : path);
  }, [state, restored, path]);

  useEffect(() => {
    let live = true;
    const list = (url) => fetch(`${api}/${url}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])).then((v) => (Array.isArray(v) ? v : [])).catch(() => []);
    const put = (patch) => { if (live) setPlaces((p) => ({ ...p, ...patch })); };
    // Each as soon as it arrives: the department names' colours need `all`.
    list("department").then((all) => put({ all }));
    list("projects").then((projects) => put({ projects }));
    fetch(`${api}/settings`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((settings) => (settings?.role === "super_admin" ? null : list("department?mine=1")))
      .then((mine) => put({ mine }));
    return () => { live = false; };
  }, [api]);

  const listParams = useCallback(() => {
    const params = new URLSearchParams(writeDecisionState({ query: "", departmentId, projectId, status, sort, page: 1 }));
    if (query) params.set("query", query);
    return params;
  }, [query, departmentId, projectId, status, sort]);

  useEffect(() => {
    if (!restored) return;
    const controller = new AbortController();
    const params = listParams();
    if (isReviewQueue(status)) params.set("limit", "500");
    else if (query) params.set("limit", "100");
    else { params.set("limit", String(PAGE_SIZE)); params.set("offset", String((page - 1) * PAGE_SIZE)); }
    setBusy(true);
    setError("");
    fetch(`${api}/decisions?${params}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Couldn't load decisions.");
        return body;
      })
      .then((body) => {
        if (controller.signal.aborted) return;
        // The last decision of the last page is gone (its outcome changed).
        if (!body.decisions.length && page > 1) return update({ page: 1 });
        setData(body);
        setBusy(false);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(e.message);
        setBusy(false);
      });
    return () => controller.abort();
  }, [api, restored, listParams, status, query, page, run, update]);

  const closeDecision = useCallback(() => setState((s) => ({ ...s, decisionId: "" })), []);
  const closeLog = useCallback(() => setLogging(false), []);
  const open = (id) => setState((s) => ({ ...s, decisionId: id }));
  const changed = () => { reload(); window.dispatchEvent(new Event(DECISIONS_REVIEWED_EVENT)); };

  async function review(ids, action) {
    setReviewing(true);
    try {
      let failed = 0;
      for (let i = 0; i < ids.length; i += 100) { // the API's limit
        const res = await fetch(`${api}/decisions/bulk-review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: ids.slice(i, i + 100), action }),
        });
        if (!res.ok) throw new Error();
        failed += (await res.json()).failed;
      }
      const done = ids.length - failed;
      if (done) toast.success(`${done} ${done === 1 ? "decision" : "decisions"} ${action === "confirm" ? "confirmed" : "rejected"}.`);
      if (failed) toast.error(`${failed} ${failed === 1 ? "decision" : "decisions"} couldn't be ${action === "confirm" ? "confirmed" : "rejected"}.`);
    } catch {
      toast.error("Your review wasn't saved. Please try again.");
    } finally {
      setReviewing(false);
      changed();
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const params = listParams();
      params.set("format", "csv");
      const res = await fetch(`${api}/decisions?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "decisions.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("The export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  async function saveLesson(form) {
    const { decision, lesson } = lessonFor;
    setSavingLesson(true);
    try {
      const res = await fetch(`${api}/decisions/${encodeURIComponent(decision.id)}/lessons`, {
        method: lesson ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, lessonId: lesson?.id }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The lesson wasn't saved. Please try again.");
      toast.success(body.status === "published" ? "Lesson published." : "Lesson saved as a draft.");
      setLessonFor(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSavingLesson(false);
    }
  }

  async function copyLink(id) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}?decision=${encodeURIComponent(id)}`);
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy the link.");
    }
  }

  const decisions = data?.decisions || [];
  const summary = data?.summary || null;
  const canReview = Boolean(data?.canReview);
  const queue = isReviewQueue(status);
  const total = data ? listTotal(state, data) : 0;
  const filtered = Boolean(query || departmentId || projectId || status);
  const quick = [
    ["active", summary?.active],
    ["superseded", summary?.superseded],
    ["reversed", summary?.reversed],
    ...(canReview ? [["pending", data.reviewQueueCount]] : []),
  ];
  const outcomes = ["active", "superseded", "reversed", ...(canReview || queue ? ["pending", "rejected"] : [])];

  return (
    <Layout orgId={orgId}>
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 pt-10 md:flex-row md:items-center lg:pt-0">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Decisions</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Why past decisions were made, whether they held, and what was learned since.</p>
          </div>
          <div className="flex shrink-0 gap-3">
            <button type="button" disabled={exporting || !total} onClick={exportCsv} title="Download this list as a CSV file" className={cn(controlClass, "border-gray-200 font-medium text-gray-900 disabled:opacity-50 dark:text-gray-100")}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />} Export
            </button>
            {canReview ? (
              <button type="button" onClick={() => setLogging(true)} className="inline-flex h-[42px] items-center gap-2 rounded-lg bg-primary-600 px-[18px] text-sm font-semibold text-white hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                <Plus className="h-4 w-4" aria-hidden /> Log decision
              </button>
            ) : null}
          </div>
        </div>

        {error ? null : <DecisionStats summary={summary} pending={data && !canReview ? null : data?.reviewQueueCount ?? 0} />}

        <div className={`${panel} space-y-3.5 p-4`}>
          <form
            role="search"
            onSubmit={(e) => { e.preventDefault(); const text = input.trim(); setInput(text); update({ query: text }); reload(); }}
            className="flex flex-wrap items-center gap-2.5"
          >
            <div className="flex h-[42px] min-w-0 flex-1 basis-full items-center gap-2.5 rounded-lg border border-gray-300 bg-white px-3.5 focus-within:ring-2 focus-within:ring-ring xl:basis-64 dark:border-gray-600 dark:bg-gray-900">
              <Search className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
              <input
                type="search"
                aria-label="Search decisions"
                placeholder="Search decisions by statement or rationale…"
                maxLength={500}
                value={input}
                onChange={(e) => { setInput(e.target.value); if (!e.target.value && query) update({ query: "" }); }}
                className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
              />
              <button type="submit" className="sr-only">Search</button>
            </div>
            <Select label="Department" all="All departments" value={departmentId} onChange={(id) => update({ departmentId: id })} options={(places.mine || places.all).map((d) => [d.id, d.name])} className="w-full sm:w-[170px]" />
            <Select label="Project" all="All projects" value={projectId} onChange={(id) => update({ projectId: id })} options={places.projects.map((p) => [p.id, p.name])} className="w-full sm:w-40" />
            <Select label="Outcome" all="Any outcome" value={status} onChange={(value) => update({ status: value })} options={outcomes.map((s) => [s, STATUS_LABELS[s]])} className="w-full sm:w-[150px]" />
          </form>
          <div role="group" aria-label="Quick filters" className="flex flex-wrap items-center gap-2">
            <span className="text-overline uppercase text-(--overline)" aria-hidden>Quick filters</span>
            {quick.map(([key, count]) => (
              <button
                key={key}
                type="button"
                aria-pressed={status === key}
                onClick={() => update({ status: status === key ? "" : key })}
                className={cn(
                  "inline-flex items-center gap-[5px] rounded-full px-[9px] py-[3px] text-xs font-medium hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tone(STATUS_STYLE[key].tone),
                  status === key && "ring-1 ring-current",
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_STYLE[key].dot)} aria-hidden />
                {STATUS_LABELS[key]}{count == null ? "" : ` · ${count}`}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
            {error} <button type="button" onClick={reload} className="font-semibold underline">Try again</button>
          </div>
        ) : (
          <section aria-label="Decisions" aria-busy={busy} className={`${panel} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <h2 className="flex items-center gap-2 text-section font-semibold text-gray-900 dark:text-gray-100">
                {queue ? STATUS_LABELS[status] : "Decisions"} {data ? <Pill tone="blue">{total}</Pill> : null}
              </h2>
              {queue || query ? (
                <p className="text-label text-gray-500 dark:text-gray-400">{queue ? "By document, surest first" : "Best match first"}</p>
              ) : (
                <label className="relative flex items-center gap-1.5 text-label text-gray-500 dark:text-gray-400">
                  Sort by
                  <select value={sort} onChange={(e) => update({ sort: e.target.value })} className="cursor-pointer appearance-none rounded bg-transparent pr-5 font-semibold text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-gray-800 dark:text-gray-100">
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-0 h-[13px] w-[13px]" aria-hidden />
                </label>
              )}
            </div>

            {!data ? <Loading /> : !decisions.length ? (
              <div className="border-t border-gray-200 px-6 py-14 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                <p>{status === "pending" ? "Nothing is waiting for review." : filtered ? "No decisions match these filters." : "No decisions yet."}</p>
                {filtered ? (
                  <button type="button" onClick={() => { setInput(""); update({ query: "", departmentId: "", projectId: "", status: "" }); }} className={cn(linkClass, "mt-3")}>Show all decisions</button>
                ) : canReview && data.reviewQueueCount ? (
                  <button type="button" onClick={() => update({ status: "pending" })} className={cn(linkClass, "mt-3")}>Review the {data.reviewQueueCount} KMS found in your documents</button>
                ) : null}
              </div>
            ) : (
              <div className={cn(busy && "pointer-events-none opacity-60")}>
                {isReviewQueue(decisions[0].status) ? (
                  <DecisionReviewQueue decisions={decisions} busy={reviewing} onOpen={open} onReview={review} />
                ) : (
                  <ul>
                    {decisions.map((d) => (
                      <DecisionRow key={d.id} decision={d} departments={places.all} onOpen={() => open(d.id)} onLesson={(lesson) => setLessonFor({ decision: d, lesson })} onCopyLink={() => copyLink(d.id)} />
                    ))}
                  </ul>
                )}
                {!queue && !query && total > PAGE_SIZE ? (
                  <div className="border-t border-gray-200 dark:border-gray-700">
                    <Pagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} pageSize={PAGE_SIZE} total={total} count={decisions.length} onPageChange={(p) => update({ page: p })} noun="decision" />
                  </div>
                ) : null}
              </div>
            )}

            <p className="border-t border-gray-200 bg-gray-50 px-5 py-3.5 text-label text-gray-500 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-400">
              Decisions are captured from documents and meeting recordings.{canReview ? " Missing one? Use “Log decision”." : ""}
            </p>
          </section>
        )}
      </div>

      {decisionId ? <DecisionDetailModal key={decisionId} orgId={orgId} decisionId={decisionId} onClose={closeDecision} onChanged={changed} /> : null}
      {logging ? <LogDecisionModal orgId={orgId} onClose={closeLog} onLogged={() => { setLogging(false); toast.success("Decision logged."); setInput(""); update({ query: "", status: "", departmentId: "", projectId: "" }); reload(); }} /> : null}
      <LessonFormModal
        isOpen={Boolean(lessonFor)}
        lesson={lessonFor?.lesson || null}
        canPublish={Boolean(lessonFor?.lesson ? lessonFor.lesson.canPublish : lessonFor?.decision.canReview)}
        isSaving={savingLesson}
        onClose={() => setLessonFor(null)}
        onSave={saveLesson}
      />
    </Layout>
  );
}

// Layout has its own ToastProvider, but the page itself reports errors.
export default function DecisionsPage({ params }) {
  const { orgId } = use(params);
  return <ToastProvider><Decisions key={orgId} orgId={orgId} /></ToastProvider>;
}
