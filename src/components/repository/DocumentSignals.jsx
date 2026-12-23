"use client";

import { useState } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import { CATEGORIES } from "@/lib/repository/listing.mjs";
import { cn } from "@/lib/utils";
import { documentReadiness } from "./documentDisplay";

const noteClass = "rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-label text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200";
const infoClass = "rounded-lg border border-primary-100 bg-primary-50 p-3.5 text-label text-gray-800 dark:border-primary-800 dark:bg-primary-900/20 dark:text-gray-200";
const primaryClass = "inline-flex items-center gap-1 rounded-md bg-primary-600 px-3 py-1.5 font-semibold text-white hover:bg-primary-700 disabled:opacity-50";
const secondaryClass = "inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-3 py-1.5 font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700";
const selectClass = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";

const percent = (value) => (value == null || Number.isNaN(Number(value)) ? null : `${Math.round(Number(value) * 100)}%`);

function ClassificationReview({ document, departments, actions }) {
  const [category, setCategory] = useState(document.category || "");
  const [departmentId, setDepartmentId] = useState(document.departmentId || document.suggestedDepartmentId || "");
  const options = new Map(departments.map((d) => [d.id, d]));
  for (const d of [document.suggestedDepartment, document.department]) if (d?.id) options.set(d.id, d);
  const suggested = document.suggestedDepartment?.name;
  return (
    <form
      className={infoClass}
      onSubmit={(e) => { e.preventDefault(); actions.saveClassification({ category, departmentId }); }}
    >
      <p className="font-semibold">Classification review</p>
      <p className="mt-0.5 text-gray-600 dark:text-gray-400">
        Confirm where this document belongs.
        {suggested ? ` Suggested department: ${suggested}${percent(document.departmentSuggestionConfidence) ? ` (${percent(document.departmentSuggestionConfidence)})` : ""}.` : ""}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="font-medium">Category</span>
          <select className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Uncategorized</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-medium">Department</span>
          <select className={selectClass} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">Org-wide / no department</option>
            {[...options.values()].map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      </div>
      <button type="submit" disabled={actions.pending === "classification"} className={cn(primaryClass, "mt-3")}>
        {actions.pending === "classification" ? "Saving…" : "Confirm classification"}
      </button>
    </form>
  );
}

/**
 * Everything KMS wants a person to look at on a document. People who can't
 * act on a signal still see it, without the buttons.
 */
export default function DocumentSignals({ document, departments = [], actions }) {
  const { permissions = {}, classificationStatus } = document;
  const { message, dot } = documentReadiness(document);
  const toClassify = classificationStatus !== "published" || document.suggestedDepartmentId;
  const busy = (key) => actions.pending === key;

  return (
    <>
      {message ? (
        <p className="flex items-start gap-2 text-label text-gray-600 dark:text-gray-300">
          <span className={cn("mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full", dot)} aria-hidden /> {message}
        </p>
      ) : null}

      {toClassify && permissions.classify ? (
        // The key resets the form when the saved values change.
        <ClassificationReview
          key={`${document.id}:${document.category}:${document.departmentId}:${document.suggestedDepartmentId}`}
          document={document} departments={departments} actions={actions}
        />
      ) : null}

      {(document.projectLinks || []).map((link) => (
        <div key={link.id} className={infoClass}>
          <p className="font-semibold">Suggested for project: {link.project?.name || "Project"}</p>
          <p className="mt-0.5 text-gray-600 dark:text-gray-400">
            Confidence {percent(link.confidence || 0)}{link.evidence ? ` · ${link.evidence}` : ""}
          </p>
          {permissions.reviewProjects ? (
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={busy(`project-${link.id}`)} onClick={() => actions.reviewProject(link.id, "confirmed")} className={primaryClass}>
                <Check className="h-3.5 w-3.5" aria-hidden /> Add to project
              </button>
              <button type="button" disabled={busy(`project-${link.id}`)} onClick={() => actions.reviewProject(link.id, "dismissed")} className={secondaryClass}>
                <X className="h-3.5 w-3.5" aria-hidden /> Dismiss
              </button>
            </div>
          ) : null}
        </div>
      ))}

      {(document.duplicatesAsDocument || []).map((duplicate) => (
        <div key={duplicate.id} className={noteClass}>
          <p className="flex items-start gap-2 font-semibold">
            <AlertTriangle className="mt-px h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">Possible duplicate of {duplicate.duplicateOf?.filename || "another document"}</span>
          </p>
          <p className="mt-0.5">Similarity {percent(duplicate.similarity || 0)}</p>
          {permissions.reviewDuplicates ? (
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={busy(`duplicate-${duplicate.id}`)} onClick={() => actions.reviewDuplicate(duplicate.id, "confirmed")} className={primaryClass}>
                <Check className="h-3.5 w-3.5" aria-hidden /> Confirm
              </button>
              <button type="button" disabled={busy(`duplicate-${duplicate.id}`)} onClick={() => actions.reviewDuplicate(duplicate.id, "dismissed")} className={secondaryClass}>
                <X className="h-3.5 w-3.5" aria-hidden /> Dismiss
              </button>
            </div>
          ) : null}
        </div>
      ))}

      {document.lifecycleSuggestion ? (
        <div className={cn(noteClass, "flex items-start justify-between gap-3")}>
          <div>
            <p className="font-semibold">
              {document.lifecycleSuggestion === "archived" ? "May be outdated: consider archiving it" : `Lifecycle review suggested: ${document.lifecycleSuggestion}`}
            </p>
            {document.lifecycleSuggestionReason ? <p className="mt-0.5">{document.lifecycleSuggestionReason}</p> : null}
          </div>
          {permissions.classify ? (
            <button type="button" disabled={busy("dismiss-lifecycle")} onClick={actions.dismissLifecycleSuggestion} className={secondaryClass}>
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
