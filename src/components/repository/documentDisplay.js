// How a repository document is shown: labels and colours used by the table,
// the cards and the split view.
import { fileExtension, isImageFile, mediaKind, SUPPORTED_FORMATS } from "@/lib/fileFormats";
import { isProcessingStatus } from "@/lib/documentStatus";
import { UNCATEGORIZED } from "@/lib/repository/listing.mjs";

const TONES = {
  blue: "bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300",
  green: "bg-green-50 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  red: "bg-red-50 text-red-600 dark:bg-red-900/40 dark:text-red-300",
  violet: "bg-violet-50 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300",
  teal: "bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300",
  gray: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
};
export const tone = (name) => TONES[name] || TONES.gray;

export const TEXT_TONES = {
  blue: "text-primary-600 dark:text-primary-300",
  green: "text-green-700 dark:text-green-300",
  amber: "text-amber-700 dark:text-amber-300",
  red: "text-red-600 dark:text-red-300",
  violet: "text-violet-600 dark:text-violet-300",
  teal: "text-teal-700 dark:text-teal-300",
  gray: "text-gray-700 dark:text-gray-300",
};

// Same order as the sidebar's department dots (AppSidebar DEPT_COLORS).
const DEPARTMENT_TONES = ["blue", "green", "amber", "violet", "teal", "red"];

/** The department a document belongs to: its own, else its project's. */
export function documentDepartment(doc, departments = []) {
  const department = doc.department || doc.project?.department || null;
  if (!department) return { name: "Org-wide", tone: "gray" };
  const index = departments.findIndex((d) => d.id === department.id);
  return { name: department.name, tone: DEPARTMENT_TONES[Math.max(index, 0) % DEPARTMENT_TONES.length] };
}

const CATEGORY_TONES = {
  Policies: "violet",
  "Product Knowledge": "violet",
  SOPs: "red",
  Reports: "red",
  "Meeting Knowledge": "teal",
  "Historical Documents": "gray",
  Other: "gray",
};
export function documentCategory(doc) {
  return doc.category
    ? { name: doc.category, tone: CATEGORY_TONES[doc.category] || "gray" }
    : { name: UNCATEGORIZED, tone: "amber" };
}

const LIFECYCLES = {
  published: ["Published", "green", "bg-green-500"],
  draft: ["Draft", "amber", "bg-amber-500"],
  in_review: ["In review", "blue", "bg-primary-600"],
  archived: ["Archived", "gray", "bg-gray-400"],
  retired: ["Retired", "red", "bg-red-600"],
};
export function documentLifecycle(doc) {
  const [name, toneName, dot] = LIFECYCLES[doc.lifecycle] || LIFECYCLES.published;
  return { name, tone: toneName, dot };
}

/** What moving a document to a lifecycle state is called in menus. */
export const TRANSITION_LABELS = {
  published: "Publish",
  draft: "Move to draft",
  archived: "Archive",
  retired: "Retire",
};

// The classifier's confidence, or null while the classification is pending.
export function documentConfidence(doc) {
  if (doc.classificationStatus !== "published") return { pending: true, percent: null };
  const value = Number(doc.categoryConfidence);
  return {
    pending: false,
    percent: doc.categoryConfidence == null || Number.isNaN(value) ? null : Math.round(value * 100),
  };
}

/** Whether KMS has finished reading the file, with what to tell the user when it couldn't. */
export function documentReadiness(doc) {
  const { status } = doc;
  const name = doc.filename || "";
  if (status === "skipped_too_large")
    return { label: "Not indexed", dot: "bg-gray-400", message: "Larger than the SharePoint file size limit: not searchable by content. Open it in SharePoint." };
  if (status === "password_protected")
    return { label: "Locked", dot: "bg-red-600", message: "Password-protected: KMS can't read it. Remove the password, save it as .pptx and upload it again." };
  if (status === "unreadable_file")
    return {
      label: "Unreadable",
      dot: "bg-red-600",
      message: isImageFile(name)
        ? "KMS couldn't read this file: it isn't a valid PNG or JPG image."
        : mediaKind(name)
          ? "KMS couldn't read this recording."
          : "KMS couldn't read this file: it isn't a valid PowerPoint (.pptx) file.",
    };
  if (status === "no_text_found")
    return { label: "No text", dot: "bg-amber-500", message: "No text was found in this image and no description could be made, so search can only find it by name. An admin can add an OpenAI key and reprocess it." };
  if (["error", "failed", "chunk_failed", "ocr_failed"].includes(status))
    return { label: "Failed", dot: "bg-red-600", message: "KMS couldn't finish processing this document. Open it to see what's missing or process it again." };
  if (status === "pending" || isProcessingStatus(status))
    return { label: "Processing", dot: "bg-amber-500", message: "KMS is still processing this document." };
  return { label: "Ready", dot: "bg-green-500", message: null };
}

// E14: an asset written in KMS from a template, a SharePoint page or a ServiceNow article has no file.
export const hasFile = (doc) => !["page", "article", "asset"].includes(doc.contentType);

const CONTENT_BADGES = { page: ["PAGE", "SharePoint page"], article: ["KB", "Knowledge article"], asset: ["DOC", "Written from a template"] };
export function fileBadge(doc) {
  if (CONTENT_BADGES[doc.contentType]) return CONTENT_BADGES[doc.contentType][0];
  const ext = fileExtension(doc.filename).slice(1).toUpperCase();
  return ext && ext.length <= 4 ? ext : "FILE";
}
export function fileTypeLabel(doc) {
  if (CONTENT_BADGES[doc.contentType]) return CONTENT_BADGES[doc.contentType][1];
  const ext = fileExtension(doc.filename);
  const format = SUPPORTED_FORMATS.find((f) => f.ext === ext);
  return format ? `${format.label} (${ext})` : ext || "File";
}

export const documentTitle = (doc) => doc.filename || doc.title || "Untitled document";

export function formatDay(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "Unknown date";
}

/** Short reasons a document needs someone's attention, for the marker beside its name. */
export function attentionReasons(doc) {
  const reasons = [];
  if (doc.classificationStatus === "needs_review" || doc.suggestedDepartmentId) reasons.push("Classification to review");
  if (doc.duplicatesAsDocument?.length) reasons.push("Possible duplicate");
  if (doc.projectLinks?.length) reasons.push("Suggested for a project");
  if (doc.lifecycleSuggestion) reasons.push(doc.lifecycleSuggestion === "archived" ? "May be outdated" : "Lifecycle review suggested");
  return reasons;
}
