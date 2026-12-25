"use client";

import { useState } from "react";
import { ChevronDown, ChevronsUpDown, ChevronUp, Download, Eye } from "lucide-react";
import { useDocumentActions } from "@/hooks/useDocumentActions";
import { cn } from "@/lib/utils";
import {
  AttentionMarker, CategoryPill, ConfidenceBar, DepartmentPill, DocumentMenu, FileBadge, IconButton,
  LifecyclePill, MatchLink, PendingPill, SelectBox, TagsDialog, TopicLabel,
} from "./DocumentParts";
import { documentConfidence, documentReadiness, documentTitle, formatDay, hasFile } from "./documentDisplay";

// Columns drop out as the panel narrows: topic, then confidence.
const CONFIDENCE = "hidden @4xl:table-cell";
const TOPIC = "hidden @5xl:table-cell";
const cell = "border-b border-gray-100 px-1.5 dark:border-gray-700";
const head = cn(cell, "h-10 text-left text-[11px] font-semibold uppercase tracking-[0.5px] text-gray-500 dark:text-gray-400");

function SortHeader({ label, active, direction, onClick }) {
  const Icon = !active ? ChevronsUpDown : direction === "ascending" ? ChevronUp : ChevronDown;
  return (
    <button type="button" onClick={onClick} title={active ? "Back to the usual order" : `Sort by ${label.toLowerCase()}`} className={cn("inline-flex items-center gap-1 rounded uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", active ? "text-primary-600 dark:text-primary-300" : "hover:text-gray-900 dark:hover:text-gray-100")}>
      {label} <Icon className="h-3 w-3" aria-hidden />
    </button>
  );
}

function Row({ document, orgId, departments, selected, onSelect, onPreview, onChange, onSearchResultOpen }) {
  const actions = useDocumentActions(document, { departments, onChange });
  const [tagsOpen, setTagsOpen] = useState(false);
  const title = documentTitle(document);
  const confidence = documentConfidence(document);
  const readiness = documentReadiness(document);
  const preview = () => { onSearchResultOpen?.(); onPreview(); };
  return (
    <tr className={cn("h-[62px]", selected ? "bg-gray-50 dark:bg-gray-700/40" : "hover:bg-gray-50/60 dark:hover:bg-gray-700/20")}>
      <td className={cn(cell, "pl-4")}><SelectBox label={`Select ${title}`} checked={selected} onChange={onSelect} /></td>
      <td className={cell}>
        <div className="flex min-w-0 items-center gap-3">
          <FileBadge document={document} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={preview} title={title} className="truncate rounded text-left text-sm font-semibold leading-[18px] text-gray-900 hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-gray-100 dark:hover:text-primary-300">
                {title}
              </button>
              <AttentionMarker document={document} onClick={preview} />
            </div>
            {document.match?.locator ? (
              <MatchLink document={document} onSearchResultOpen={onSearchResultOpen} />
            ) : (
              <p className="truncate text-xs text-gray-500 dark:text-gray-400" title={readiness.message || undefined}>
                Uploaded {formatDay(document.createdAt)}
                {readiness.message ? ` · ${readiness.label}` : ""}
              </p>
            )}
          </div>
        </div>
      </td>
      <td className={cell}><DepartmentPill document={document} departments={departments} /></td>
      <td className={cell}><CategoryPill document={document} /></td>
      <td className={cell}><LifecyclePill document={document} /></td>
      <td className={cn(cell, CONFIDENCE)}>
        {confidence.pending ? <PendingPill /> : confidence.percent == null ? <span className="text-gray-400">—</span> : (
          <span className="flex items-center gap-2">
            <ConfidenceBar percent={confidence.percent} className="w-[68px]" />
            <span className="text-label font-semibold text-primary-600 dark:text-primary-300">{confidence.percent}%</span>
          </span>
        )}
      </td>
      <td className={cn(cell, TOPIC)}><TopicLabel document={document} orgId={orgId} /></td>
      <td className={cn(cell, "pr-4")}>
        <div className="flex justify-end gap-1">
          <IconButton icon={Eye} label={`Preview ${title}`} onClick={preview} />
          {hasFile(document) ? <IconButton icon={Download} label={`Download ${title}`} onClick={actions.download} busy={actions.pending === "download"} /> : null}
          <DocumentMenu full document={document} orgId={orgId} actions={actions} onEditTags={() => setTagsOpen(true)} onSearchResultOpen={onSearchResultOpen} />
        </div>
        <TagsDialog document={document} orgId={orgId} open={tagsOpen} onClose={() => setTagsOpen(false)} />
      </td>
    </tr>
  );
}

export default function RepositoryTable({
  documents, orgId, departments, sort, onSortChange, selected, onSelectedChange, onPreview, onChange, onSearchResultOpen,
}) {
  const chosen = documents.filter((d) => selected.has(d.id)).length;
  const toggleSort = (key) => onSortChange(sort === key ? "" : key);
  const toggle = (id, on) => {
    const next = new Set(selected);
    if (on) next.add(id); else next.delete(id);
    onSelectedChange(next);
  };
  return (
    <div className="@container overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-0">
        <thead className="bg-surface-subtle">
          <tr>
            <th scope="col" className={cn(head, "w-[50px] pl-4")}>
              <SelectBox
                label="Select every document on this page"
                checked={chosen > 0 && chosen === documents.length}
                indeterminate={chosen > 0 && chosen < documents.length}
                onChange={(on) => onSelectedChange(on ? new Set(documents.map((d) => d.id)) : new Set())}
              />
            </th>
            <th scope="col" aria-sort={sort === "name" ? "ascending" : undefined} className={head}>
              <SortHeader label="Name" active={sort === "name"} direction="ascending" onClick={() => toggleSort("name")} />
            </th>
            <th scope="col" className={cn(head, "w-[112px]")}>Department</th>
            <th scope="col" className={cn(head, "w-[138px]")}>Category</th>
            <th scope="col" className={cn(head, "w-[112px]")}>Lifecycle</th>
            <th scope="col" aria-sort={sort === "confidence" ? "descending" : undefined} className={cn(head, CONFIDENCE, "w-[124px]")}>
              <SortHeader label="Confidence" active={sort === "confidence"} direction="descending" onClick={() => toggleSort("confidence")} />
            </th>
            <th scope="col" className={cn(head, TOPIC, "w-[185px]")}>Topic</th>
            <th scope="col" className={cn(head, "w-[118px] pr-4 text-right")}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((document) => (
            <Row
              key={document.id}
              document={document}
              orgId={orgId}
              departments={departments}
              selected={selected.has(document.id)}
              onSelect={(on) => toggle(document.id, on)}
              onPreview={() => onPreview(document)}
              onChange={onChange}
              onSearchResultOpen={onSearchResultOpen ? () => onSearchResultOpen(document) : undefined}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
