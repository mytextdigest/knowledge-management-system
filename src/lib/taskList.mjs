// My Tasks page: its URL, its order and how a due date is shown.
// No imports from the server, so the page uses it too.

export const PAGE_SIZE = 20;
export const UPCOMING_DAYS = 30;

// Sent on window after a decision or a review, so the sidebar's count follows.
export const TASKS_CHANGED_EVENT = "kms:tasks-changed";

const STATUSES = ["pending", "completed", "all"];
const SORTS = ["newest", "name"];

export function readTaskState(params) {
  const status = params.get("status");
  const sort = params.get("sort");
  return {
    tab: params.get("tab") === "reviews" ? "reviews" : "approvals",
    status: STATUSES.includes(status) ? status : "pending",
    documentId: params.get("document") || "",
    sort: SORTS.includes(sort) ? sort : "",
    page: Math.max(1, parseInt(params.get("page"), 10) || 1),
  };
}
export function writeTaskState({ tab, status, documentId, sort, page }) {
  const params = new URLSearchParams();
  if (tab === "reviews") params.set("tab", tab);
  if (status !== "pending") params.set("status", status);
  if (documentId) params.set("document", documentId);
  if (sort) params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params.toString();
}

/** The orders a list can have; the first is the usual one. Approvals have no due date. */
export function sortOptions({ tab, status }) {
  const name = ["name", "Sort: Document name"];
  if (status === "completed") return [["", "Sort: Latest first"], name];
  return tab === "reviews"
    ? [["", "Sort: Due date"], ["newest", "Sort: Furthest away"], name]
    : [["", "Sort: Longest waiting"], ["newest", "Sort: Newest first"], name];
}

const time = (value) => (value ? new Date(value).getTime() : 0);
const isOpen = (item) => item.status === "pending";
const startOf = (item) => time(item.dueAt || item.createdAt);
const endOf = (item) => time(item.decidedAt || item.completedAt || item.dueAt || item.createdAt);

/** Open tasks come before finished ones, whatever the order. */
export function sortTasks(items, sort) {
  return [...items].sort((a, b) => {
    if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
    if (sort === "name") return (a.document?.filename || "").localeCompare(b.document?.filename || "", "en", { numeric: true });
    if (!isOpen(a)) return endOf(b) - endOf(a);
    return sort === "newest" ? startOf(b) - startOf(a) : startOf(a) - startOf(b);
  });
}

/** [id, name] of every document in a list, for its filter. */
export function documentOptions(items, selected) {
  const names = new Map(items.map(({ document }) => [document.id, document.filename || "Untitled document"]));
  if (selected && !names.has(selected)) names.set(selected, "Selected document");
  return [...names].sort((a, b) => a[1].localeCompare(b[1], "en", { numeric: true }));
}

/** How far away a due date is, in calendar days, with its colour. */
export function dueIn(dueAt, now = new Date()) {
  const day = (value) => { const d = new Date(value); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const days = Math.round((day(dueAt) - day(now)) / 86400000);
  const plural = (n) => `${n} ${n === 1 ? "day" : "days"}`;
  if (days < 0) return { label: `${plural(-days)} overdue`, tone: "red", dot: "bg-red-600" };
  if (days === 0) return { label: "Due today", tone: "amber", dot: "bg-amber-500" };
  return days <= 14
    ? { label: `in ${plural(days)}`, tone: "amber", dot: "bg-amber-500" }
    : { label: `in ${plural(days)}`, tone: "gray", dot: "bg-gray-400" };
}

/** How a finished task ended. */
export const OUTCOMES = {
  approved: { label: "Approved", tone: "green", dot: "bg-green-500" },
  changes_requested: { label: "Changes requested", tone: "amber", dot: "bg-amber-500" },
  rejected: { label: "Rejected", tone: "red", dot: "bg-red-600" },
  cancelled: { label: "No longer needed", tone: "gray", dot: "bg-gray-400" },
  valid: { label: "Still valid", tone: "green", dot: "bg-green-500" },
  update: { label: "Update requested", tone: "amber", dot: "bg-amber-500" },
  retire: { label: "Retirement recommended", tone: "red", dot: "bg-red-600" },
};
export const outcome = (status) => OUTCOMES[status] || { label: String(status).replaceAll("_", " "), tone: "gray", dot: "bg-gray-400" };

/** What approving does, so nobody publishes or retires a document by surprise. */
export function approvalEffect({ stage, instance }) {
  const { definition, targetLifecycle } = instance;
  if (stage.position < definition._count.stages) return "Approving sends it on to the next stage.";
  const result = definition.kind === "decommission"
    ? (targetLifecycle === "archived" ? "archives the document" : "retires the document")
    : "publishes the document";
  return stage.approvalMode === "all"
    ? `This is the last stage. The final approval in it ${result}.`
    : `This is the last stage: approving ${result}.`;
}
