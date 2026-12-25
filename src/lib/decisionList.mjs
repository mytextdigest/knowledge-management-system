// Decisions page: its URL, its counts and its export.
// No imports from the server, so the page uses it too.
import { csvEscape } from "./analytics/usageMetrics.mjs";
import { STATUS_LABELS } from "./decisionStatus.js";

export const PAGE_SIZE = 20;
const STATUSES = Object.keys(STATUS_LABELS);

/** Outcome → pill colour and dot. */
export const STATUS_STYLE = {
  pending: { tone: "blue", dot: "bg-primary-600" },
  active: { tone: "green", dot: "bg-green-500" },
  superseded: { tone: "amber", dot: "bg-amber-500" },
  reversed: { tone: "red", dot: "bg-red-600" },
  rejected: { tone: "gray", dot: "bg-gray-400" },
};

export const isReviewQueue = (status) => status === "pending" || status === "rejected";

export function readDecisionState(params) {
  const status = params.get("status") || "";
  return {
    query: params.get("q")?.trim() || "",
    departmentId: params.get("departmentId") || "",
    projectId: params.get("projectId") || "",
    status: STATUSES.includes(status) ? status : "",
    sort: params.get("sort") === "oldest" ? "oldest" : "newest",
    page: Math.max(1, parseInt(params.get("page"), 10) || 1),
    decisionId: params.get("decision") || "",
  };
}
export function writeDecisionState({ query, departmentId, projectId, status, sort, page, decisionId }) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (departmentId) params.set("departmentId", departmentId);
  if (projectId) params.set("projectId", projectId);
  if (status) params.set("status", status);
  if (sort === "oldest") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  if (decisionId) params.set("decision", decisionId);
  return params.toString();
}

/** How many decisions the current filters have. Searches and the review queue come back whole. */
export function listTotal({ query, status }, { decisions, summary }) {
  if (query || isReviewQueue(status)) return decisions.length;
  return summary[status || "total"];
}

/** The date a decision is listed under, and what it is. */
export const decisionDate = ({ decidedAt, createdAt }) => (decidedAt ? ["Decided", decidedAt] : ["Captured", createdAt]);

const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : "");
const COLUMNS = [
  ["Decision", (d) => d.statement],
  ["Rationale", (d) => d.rationale],
  ["Outcome", (d) => STATUS_LABELS[d.status] || d.status],
  ["Outcome note", (d) => d.statusNote],
  ["Department", (d) => d.departmentName],
  ["Project", (d) => d.projectName],
  ["Decided on", (d) => day(d.decidedAt)],
  ["Captured on", (d) => day(d.createdAt)],
  ["Reviewed by", (d) => d.reviewedBy],
  ["Reviewed on", (d) => day(d.reviewedAt)],
  ["Source document", (d) => d.filename],
  ["Lesson learned", (d) => (d.lesson?.status === "published" ? d.lesson.whatHappened : "")],
];
/** The byte order mark makes Excel read it as UTF-8. */
export const decisionsCsv = (decisions) =>
  "\uFEFF" + [COLUMNS.map(([name]) => name), ...decisions.map((d) => COLUMNS.map(([, value]) => csvEscape(value(d))))].map((row) => row.join(",")).join("\r\n") + "\r\n";
