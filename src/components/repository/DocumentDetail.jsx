"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, Eye, Info, Loader2, Tag } from "lucide-react";
import { sourceLabel } from "@/components/documents/OpenInSourceLink";
import { Modal, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { useDocumentActions } from "@/hooks/useDocumentActions";
import { cn } from "@/lib/utils";
import DocumentPreview from "./DocumentPreview";
import DocumentSignals from "./DocumentSignals";
import {
  CategoryPill, ConfidenceBar, DepartmentPill, DocumentMenu, FileBadge, LifecyclePill, MatchLink,
  PendingPill, Pill, StatusMenu, TagsDialog, TopicLabel,
} from "./DocumentParts";
import {
  documentCategory, documentConfidence, documentDepartment, documentLifecycle, documentReadiness,
  documentTitle, fileBadge, fileTypeLabel, formatDay, hasFile,
} from "./documentDisplay";

const buttonClass =
  "inline-flex h-9 items-center gap-[7px] whitespace-nowrap rounded-[9px] border border-gray-200 bg-white px-[13px] text-[13px] font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700";
const cardClass = "min-w-0 rounded-[12px] bg-surface-subtle p-4";
const headingClass = "text-[11px] font-semibold uppercase text-(--overline)";

/** The document full size, over the page. */
export function PreviewDialog({ document, open, onClose }) {
  return (
    <Modal isOpen={open} onClose={onClose} size="full">
      <ModalHeader><ModalTitle className="truncate pr-10">{documentTitle(document)}</ModalTitle></ModalHeader>
      <ModalContent>{open ? <DocumentPreview document={document} large /> : null}</ModalContent>
    </Modal>
  );
}

/** Preview, facts and actions for one document (split view, and the department page's dialog). */
export default function DocumentDetail({ document, orgId, departments = [], onChange, onSearchResultOpen, onExpand }) {
  const actions = useDocumentActions(document, { departments, onChange });
  const [tagsOpen, setTagsOpen] = useState(false);
  const department = documentDepartment(document, departments);
  const confidence = documentConfidence(document);
  const readiness = documentReadiness(document);
  const slides = fileBadge(document) === "PPTX";
  const facts = [
    ["Department", department.name],
    ["Category", documentCategory(document).name],
    ["File type", fileTypeLabel(document)],
    ["Uploaded", formatDay(document.createdAt)],
    ["Lifecycle", documentLifecycle(document).name],
    ...(document.sourceProvider && document.sourceProvider !== "manual" ? [["Source", sourceLabel(document.sourceProvider)]] : []),
  ];

  return (
    <div className="@container">
      <div className={cn("px-4 py-7 @2xl:px-10", slides ? "bg-orange-50 dark:bg-gray-900" : "bg-primary-50 dark:bg-gray-900")}>
        <div className="mx-auto max-w-[640px]"><DocumentPreview document={document} /></div>
      </div>

      <div className="space-y-[18px] px-4 pb-6 pt-[22px] @2xl:px-6">
        <div className="flex flex-wrap items-center gap-3.5">
          <FileBadge document={document} className={cn("h-12 w-12 rounded-lg text-[11px]", slides && "bg-orange-50 dark:bg-gray-700")} />
          <div className="min-w-[180px] flex-1">
            <h2 className="break-words text-[19px] font-bold leading-6 text-gray-900 dark:text-gray-100">{documentTitle(document)}</h2>
            <p className="mt-0.5 text-[13px] text-gray-500 dark:text-gray-400">Uploaded {formatDay(document.createdAt)} · {department.name}</p>
          </div>
          <div className="flex items-center gap-2">
            {hasFile(document) ? (
              <button type="button" onClick={actions.download} disabled={actions.pending === "download"} className={buttonClass}>
                {actions.pending === "download" ? <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden /> : <Download className="h-[15px] w-[15px]" aria-hidden />}
                Download
              </button>
            ) : null}
            {onExpand ? (
              <button type="button" onClick={onExpand} className={cn(buttonClass, "border-primary-600 bg-primary-600 font-semibold text-white hover:bg-primary-700 dark:border-primary-600 dark:bg-primary-600 dark:text-white dark:hover:bg-primary-700")}>
                <Eye className="h-[15px] w-[15px]" aria-hidden /> Preview
              </button>
            ) : null}
            <DocumentMenu document={document} orgId={orgId} actions={actions} className="h-9 w-9 rounded-[9px]" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <LifecyclePill document={document} />
          <DepartmentPill document={document} departments={departments} />
          <CategoryPill document={document} />
          {document.relatedDocumentCount > 0 ? <Pill tone="teal">{document.relatedDocumentCount} related</Pill> : null}
          <MatchLink document={document} onSearchResultOpen={onSearchResultOpen} className="ml-1" />
        </div>

        <DocumentSignals document={document} departments={departments} actions={actions} />

        <div className="grid gap-4 @xl:grid-cols-2">
          <section className={cn(cardClass, "space-y-3 self-start")} aria-label="Classification">
            <h3 className={headingClass}>Classification</h3>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-gray-600 dark:text-gray-400">Classification confidence</span>
              {confidence.pending ? <PendingPill /> : (
                <span className="font-semibold text-primary-600 dark:text-primary-300">{confidence.percent == null ? "—" : `${confidence.percent}%`}</span>
              )}
            </div>
            {confidence.percent == null ? null : <ConfidenceBar percent={confidence.percent} className="h-1.5" />}
            <div className="rounded-md border border-gray-200 bg-white px-3 py-[9px] dark:border-gray-700 dark:bg-gray-800">
              <TopicLabel document={document} orgId={orgId} className="gap-2" />
            </div>
          </section>
          <section className={cardClass} aria-label="Details">
            <h3 className={headingClass}>Details</h3>
            <dl className="mt-2.5 space-y-2.5 text-[13px]">
              {facts.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="shrink-0 text-gray-500 dark:text-gray-400">{label}</dt>
                  <dd className="min-w-0 truncate text-right font-medium text-gray-900 dark:text-gray-100" title={value}>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <StatusMenu document={document} actions={actions} label="Change status" />
            <span className="inline-flex items-center gap-1.5 text-[13px] text-gray-600 dark:text-gray-400">
              <span className={cn("h-1.5 w-1.5 rounded-full", readiness.dot)} aria-hidden /> {readiness.label}
            </span>
          </div>
          <div className="flex gap-2">
            <Link href={`/document?id=${document.id}`} onClick={() => onSearchResultOpen?.()} title="Open the full document viewer to read, chat with, and summarize this document" className={buttonClass}>
              <Info className="h-[15px] w-[15px]" aria-hidden /> View details
            </Link>
            {orgId ? (
              <button type="button" onClick={() => setTagsOpen(true)} className={buttonClass}>
                <Tag className="h-[15px] w-[15px]" aria-hidden /> {document.permissions?.classify ? "Edit tags" : "Tags"}
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {orgId ? <TagsDialog document={document} orgId={orgId} open={tagsOpen} onClose={() => setTagsOpen(false)} /> : null}
    </div>
  );
}
