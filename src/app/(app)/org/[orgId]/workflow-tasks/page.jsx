"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, CircleCheck, History, RefreshCw } from "lucide-react";
import { outlineButton, panel } from "@/components/knowledge-graph/graphNodes";
import Layout from "@/components/layout/Layout";
import { Pill } from "@/components/repository/DocumentParts";
import { Pagination } from "@/components/repository/ListingControls";
import { Select } from "@/components/repository/RepositoryFilters";
import TaskDialog from "@/components/tasks/TaskDialog";
import TaskRow from "@/components/tasks/TaskRow";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { documentOptions, PAGE_SIZE, readTaskState, sortOptions, sortTasks, writeTaskState } from "@/lib/taskList.mjs";
import { cn } from "@/lib/utils";

const TABS = [["approvals", "Approvals"], ["reviews", "Periodic reviews"]];
const STATUSES = [["pending", "Pending"], ["completed", "Completed"], ["all", "All"]];
const COMING_UP = 5;
const linkClass = "font-semibold text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-primary-300";
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

async function load(api, signal) {
  const get = async (url) => {
    const res = await fetch(`${api}/${url}`, { signal, cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Couldn't load your tasks.");
    return body;
  };
  const [openTasks, doneTasks, openReviews, doneReviews] = await Promise.all([
    get("workflow-tasks?status=pending"),
    get("workflow-tasks?status=completed"),
    get("reviews?mine=1&status=pending&upcoming=1"),
    get("reviews?mine=1&status=completed"),
  ]);
  const approvals = (list) => list.items.map((t) => ({ ...t, document: t.instance.document }));
  const upcoming = openReviews.upcoming || [];
  return {
    approvals: { pending: approvals(openTasks), completed: approvals(doneTasks), totals: [openTasks.total, doneTasks.total] },
    reviews: { pending: [...openReviews.items, ...upcoming], completed: doneReviews.items, totals: [openReviews.total + upcoming.length, doneReviews.total] },
  };
}

function Count({ active, children, className }) {
  return (
    <span className={cn("rounded-full px-[7px] py-px text-pill font-medium", active ? "bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300" : "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300", className)}>
      {children}
    </span>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Loading your tasks">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-3.5 border-t border-gray-200 px-5 py-3.5 first:border-t-0 motion-reduce:animate-none dark:border-gray-700">
          <div className="h-10 w-10 shrink-0 rounded-lg bg-gray-100 dark:bg-gray-700" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/3 rounded bg-gray-100 dark:bg-gray-700" />
            <div className="h-3 w-1/4 rounded bg-gray-100 dark:bg-gray-700" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Empty({ orgId, state, onChange }) {
  const { tab, status, documentId } = state;
  const caughtUp = status === "pending" && !documentId;
  const [title, text] = documentId
    ? ["Nothing for this document", "Choose another document, or show them all."]
    : status !== "pending"
      ? ["Nothing here yet", tab === "reviews" ? "Reviews you finish are kept here." : "Approvals you decide are kept here."]
      : tab === "reviews"
        ? ["You’re all caught up", "No periodic reviews are due in the next 30 days. We’ll notify you when one is due."]
        : ["You’re all caught up", "No approvals are waiting for you. We’ll notify you as soon as a document needs your sign-off."];
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span className={cn("flex h-14 w-14 items-center justify-center rounded-full", caughtUp ? "bg-green-50 text-green-700 dark:bg-green-900/40 dark:text-green-300" : "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300")}>
        {caughtUp ? <CircleCheck className="h-6 w-6" aria-hidden /> : <History className="h-6 w-6" aria-hidden />}
      </span>
      <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
      <p className="max-w-[520px] text-sm leading-5 text-gray-500 dark:text-gray-400">{text}</p>
      {documentId ? <button type="button" onClick={() => onChange({ documentId: "" })} className={cn(linkClass, "text-sm")}>Show all documents</button> : null}
      {caughtUp ? (
        <div className="flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={() => onChange({ status: "completed", sort: "" })} className={outlineButton}><History className="h-4 w-4" aria-hidden /> View completed</button>
          <Link href={`/org/${encodeURIComponent(orgId)}/notifications#preferences`} className={cn("inline-flex h-[42px] items-center gap-2 rounded-lg px-3.5 text-sm", linkClass)}><Bell className="h-4 w-4" aria-hidden /> Notification settings</Link>
        </div>
      ) : null}
    </div>
  );
}

function MyTasks({ orgId }) {
  const toast = useToast();
  const [state, setState] = useState(readTaskState(new URLSearchParams()));
  const [restored, setRestored] = useState(false);
  const [run, setRun] = useState(0);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null); // { tab, task }

  const { tab, status, documentId, sort, page } = state;
  const update = useCallback((patch) => setState((s) => ({ ...s, page: 1, ...patch })), []);
  const reload = () => setRun((n) => n + 1);

  // The view lives in the URL, so Back from a document returns to it.
  const path = `/org/${orgId}/workflow-tasks`;
  useEffect(() => {
    const restore = () => {
      if (window.location.pathname !== path) return; // Back is leaving this page
      setState(readTaskState(new URLSearchParams(window.location.search)));
      setRestored(true);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [path]);

  useEffect(() => {
    if (!restored || window.location.pathname !== path) return;
    const search = writeTaskState(state);
    if (search !== window.location.search.slice(1))
      window.history.replaceState(null, "", search ? `${path}?${search}` : path);
  }, [state, restored, path]);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    load(`/api/org/${encodeURIComponent(orgId)}`, controller.signal)
      .then((next) => { if (!controller.signal.aborted) { setData(next); setBusy(false); } })
      .catch((e) => { if (!controller.signal.aborted) { setError(e.message); setBusy(false); } });
    return () => controller.abort();
  }, [orgId, run]);

  const list = data?.[tab];
  const everything = useMemo(() => (list ? [...list.pending, ...list.completed] : []), [list]);
  const shown = useMemo(() => {
    const items = !list ? [] : status === "all" ? everything : list[status];
    return sortTasks(documentId ? items.filter((t) => t.document.id === documentId) : items, sort);
  }, [list, everything, status, documentId, sort]);
  const comingUp = useMemo(() => sortTasks(data?.reviews.pending || [], "").slice(0, COMING_UP), [data]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const totals = list ? { pending: list.totals[0], completed: list.totals[1], all: list.totals[0] + list.totals[1] } : null;
  const limited = list && !documentId && shown.length < totals[status];
  const sorts = sortOptions(state);
  const row = (rowTab) => (task) => <TaskRow key={task.id || `next-${task.documentId}`} tab={rowTab} task={task} onOpen={() => setOpen({ tab: rowTab, task })} />;

  return (
    <Layout orgId={orgId}>
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 pt-10 md:flex-row md:items-center lg:pt-0">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">My Tasks</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Approvals and periodic reviews assigned to you.</p>
          </div>
          <button type="button" onClick={reload} disabled={busy} className={cn(outlineButton, "self-start md:self-auto")}>
            <RefreshCw className={cn("h-4 w-4", busy && "animate-spin motion-reduce:animate-none")} aria-hidden /> Refresh
          </button>
        </div>

        <div role="group" aria-label="Kind of task" className="flex gap-6 border-b border-gray-200 dark:border-gray-700">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => { if (tab !== key) update({ tab: key, documentId: "", sort: "" }); }}
              className={cn("-mb-px flex items-center gap-2 border-b-2 py-3 text-nav", focusRing, tab === key ? "border-primary-600 font-semibold text-primary-600 dark:border-primary-400 dark:text-primary-300" : "border-transparent font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100")}
            >
              {label} {data ? <Count active={tab === key}>{data[key].totals[0]}</Count> : null}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Status" className="flex gap-0.5 rounded-lg bg-gray-200/70 p-[3px] dark:bg-gray-900">
            {STATUSES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={status === key}
                onClick={() => update({ status: key, sort: sort === "name" ? sort : "" })}
                className={cn("flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] sm:px-3.5", focusRing, status === key ? "bg-white font-semibold text-primary-600 shadow-soft dark:bg-gray-700 dark:text-primary-300" : "font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100")}
              >
                {label} {totals ? <Count active={status === key} className={cn("px-1.5 text-[11px]", status !== key && "bg-white dark:bg-gray-800")}>{totals[key]}</Count> : null}
              </button>
            ))}
          </div>
          <div className="flex w-full gap-2.5 sm:w-auto">
            <Select label="Document" all="Any document" value={documentId} onChange={(id) => update({ documentId: id })} options={documentOptions(everything, documentId)} className="min-w-0 flex-1 sm:w-[170px] sm:flex-none" />
            <Select label="Sort" value={sort} onChange={(value) => update({ sort: value })} options={sorts} className="min-w-0 flex-1 sm:w-[190px] sm:flex-none" />
          </div>
        </div>

        {error ? (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
            {error} <button type="button" onClick={reload} className="font-semibold underline">Try again</button>
          </div>
        ) : null}

        {!data && error ? null : (
          <section aria-label={tab === "reviews" ? "Periodic reviews" : "Approvals"} aria-busy={busy} className={cn(panel, "overflow-hidden")}>
            {!data ? <Loading /> : !rows.length ? <Empty orgId={orgId} state={state} onChange={update} /> : (
              <>
                <ul>{rows.map(row(tab))}</ul>
                {pages > 1 ? (
                  <div className="border-t border-gray-200 dark:border-gray-700">
                    <Pagination page={current} totalPages={pages} pageSize={PAGE_SIZE} total={shown.length} count={rows.length} onPageChange={(p) => update({ page: p })} noun="task" />
                  </div>
                ) : null}
                {limited ? <p className="border-t border-gray-200 px-5 py-3 text-label text-gray-500 dark:border-gray-700 dark:text-gray-400">Showing {shown.length} of {totals[status]}.</p> : null}
              </>
            )}
          </section>
        )}

        {tab === "approvals" && comingUp.length ? (
          <section aria-labelledby="coming-up" className={cn(panel, "overflow-hidden")}>
            <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-4 dark:border-gray-700">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h2 id="coming-up" className="text-section font-semibold text-gray-900 dark:text-gray-100">Coming up</h2>
                <Pill tone="gray">Periodic reviews · next 30 days</Pill>
              </div>
              <button type="button" onClick={() => update({ tab: "reviews", status: "pending", documentId: "", sort: "" })} className={cn(linkClass, "shrink-0 text-label")}>View all</button>
            </div>
            <ul>{comingUp.map(row("reviews"))}</ul>
          </section>
        ) : null}
      </div>

      {open ? (
        <TaskDialog
          orgId={orgId}
          tab={open.tab}
          task={open.task}
          onClose={() => setOpen(null)}
          onDone={(message) => { setOpen(null); toast.success(message); reload(); }}
        />
      ) : null}
    </Layout>
  );
}

// Layout has its own ToastProvider, but the page itself reports what was saved.
export default function MyTasksPage({ params }) {
  const { orgId } = use(params);
  return <ToastProvider><MyTasks key={orgId} orgId={orgId} /></ToastProvider>;
}
