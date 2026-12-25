"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Funnel, Loader2, Maximize2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import DocumentDetail, { PreviewDialog } from "./DocumentDetail";
import { FileBadge, iconButtonClass, PendingPill } from "./DocumentParts";
import { documentCategory, documentConfidence, documentDepartment, documentTitle, formatDay, TEXT_TONES } from "./documentDisplay";

const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";
const toolClass = cn(iconButtonClass, "h-[30px] w-[30px] rounded-md");

function ListItem({ document, departments, active, onSelect }) {
  const ref = useRef(null);
  const department = documentDepartment(document, departments);
  const confidence = documentConfidence(document);
  // Keep the open document in sight when stepping with previous/next.
  useEffect(() => { if (active) ref.current?.scrollIntoView({ block: "nearest" }); }, [active]);
  return (
    <li ref={ref} className="relative">
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg border px-3 py-[11px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          active
            ? "border-primary-600 bg-primary-50 dark:border-primary-400 dark:bg-primary-900/30"
            : "border-transparent hover:bg-gray-50 dark:hover:bg-gray-700/40",
        )}
      >
        <FileBadge document={document} className={cn("h-[38px] w-[38px] rounded-[9px]", active && "border border-white dark:border-gray-600")} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold leading-[18px] text-gray-900 dark:text-gray-100">{documentTitle(document)}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">
            <span className={cn("truncate font-medium", TEXT_TONES[department.tone])}>{department.name}</span>
            <span aria-hidden className="h-[3px] w-[3px] shrink-0 rounded-full bg-gray-300" />
            <span className="truncate">{documentCategory(document).name}</span>
            <span aria-hidden className="h-[3px] w-[3px] shrink-0 rounded-full bg-gray-300" />
            <span className="shrink-0">{formatDay(document.createdAt)}</span>
          </span>
        </span>
        {confidence.pending ? <PendingPill dot={false} /> : confidence.percent == null ? null : (
          <span className={cn("shrink-0 text-label font-semibold", confidence.percent >= 90 ? "text-green-700 dark:text-green-300" : "text-primary-600 dark:text-primary-300")}>{confidence.percent}%</span>
        )}
      </button>
    </li>
  );
}

/**
 * The document list beside one open document. On narrow screens only the
 * document shows; closing it returns to the list.
 */
export default function RepositorySplitView({
  documents, document, documentError, position, total, orgId, departments, loading,
  search, filters, filterCount = 0, chips, sort, pagination,
  onSelect, onPrevious, onNext, onClose, onChange, onSearchResultOpen,
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (expanded) return;
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (e.target.closest?.("input, select, textarea, [role=dialog]") || window.document.querySelector("[aria-modal=true]")) return;
      onClose();
    };
    window.document.addEventListener("keydown", onKey);
    return () => window.document.removeEventListener("keydown", onKey);
  }, [expanded, onClose]);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[432px_minmax(0,1fr)]">
      <section aria-label="Documents" className={cn(panel, "hidden flex-col gap-3 p-3.5 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)]")}>
        <div className="flex items-center gap-2">
          {search}
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label={filterCount ? `Filters, ${filterCount} on` : "Filters"}
            title="Filters"
            className={cn("relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", filtersOpen || filterCount ? "border-primary-600 text-primary-600 dark:text-primary-300" : "border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700")}
          >
            <Funnel className="h-4 w-4" aria-hidden />
            {filterCount ? <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white" aria-hidden>{filterCount}</span> : null}
          </button>
        </div>
        {filtersOpen ? <div className="max-h-[45vh] shrink-0 overflow-y-auto rounded-lg bg-surface-subtle p-3">{filters}</div> : null}
        {chips}
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-2 text-label font-semibold text-gray-600 dark:text-gray-400">
            {total} {total === 1 ? "document" : "documents"}
            {loading ? <Loader2 className="h-3 w-3 animate-spin" aria-label="Loading" /> : null}
          </h2>
          {sort}
        </div>
        <ul className={cn("-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1", loading && "opacity-60")}>
          {documents.map((d) => (
            <ListItem key={d.id} document={d} departments={departments} active={d.id === document?.id} onSelect={() => onSelect(d)} />
          ))}
          {!loading && !documents.length ? <li className="px-2 py-8 text-center text-sm text-gray-500 dark:text-gray-400">No documents match these filters.</li> : null}
        </ul>
        {pagination}
      </section>

      <section aria-label="Preview" className={cn(panel, "min-w-0 overflow-hidden")}>
        <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-700">
          <p className="flex min-w-0 flex-1 items-center gap-2 text-label font-medium text-gray-500 dark:text-gray-400" aria-live="polite">
            {position ? `Document ${position} of ${total}` : "Document"}
          </p>
          <button type="button" onClick={onPrevious} disabled={!onPrevious} aria-label="Previous document" title="Previous document" className={toolClass}><ChevronLeft className="h-3.5 w-3.5" aria-hidden /></button>
          <button type="button" onClick={onNext} disabled={!onNext} aria-label="Next document" title="Next document" className={toolClass}><ChevronRight className="h-3.5 w-3.5" aria-hidden /></button>
          <button type="button" onClick={() => setExpanded(true)} disabled={!document} aria-label="Open full screen" title="Open full screen" className={toolClass}><Maximize2 className="h-3.5 w-3.5" aria-hidden /></button>
          <button type="button" onClick={onClose} aria-label="Close preview" title="Close preview" className={toolClass}><X className="h-3.5 w-3.5" aria-hidden /></button>
        </div>
        {document ? (
          <DocumentDetail
            key={document.id}
            document={document}
            orgId={orgId}
            departments={departments}
            onChange={onChange}
            onSearchResultOpen={onSearchResultOpen ? () => onSearchResultOpen(document) : undefined}
            onExpand={() => setExpanded(true)}
          />
        ) : (
          <div className="flex min-h-[320px] items-center justify-center p-8 text-center text-sm text-gray-500 dark:text-gray-400">
            {documentError || <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading document" />}
          </div>
        )}
      </section>
      {document ? <PreviewDialog document={document} open={expanded} onClose={() => setExpanded(false)} /> : null}
    </div>
  );
}
