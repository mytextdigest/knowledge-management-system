"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, Eye, Info, Tag } from "lucide-react";
import { sourceLabel } from "@/components/documents/OpenInSourceLink";
import { Modal, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { useDocumentActions } from "@/hooks/useDocumentActions";
import { cn } from "@/lib/utils";
import DocumentDetail from "./DocumentDetail";
import {
  AttentionMarker, CategoryPill, ConfidenceBar, DocumentMenu, FileBadge, IconButton, iconButtonClass,
  LifecyclePill, MatchLink, PendingPill, Pill, StatusMenu, TagsDialog, TopicLabel,
} from "./DocumentParts";
import { documentConfidence, documentDepartment, documentReadiness, documentTitle, formatDay, hasFile, TEXT_TONES } from "./documentDisplay";

const actionClass = "h-[30px] w-[30px]";

/**
 * A document as a card (repository card view, department page). Preview calls
 * onPreview; without it, the preview and its actions open in a dialog.
 */
export default function RepositoryDocumentCard({ document, orgId, departments = [], onChange, onPreview, onSearchResultOpen }) {
  const actions = useDocumentActions(document, { departments, onChange });
  const [thumbFailed, setThumbFailed] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const showThumbnail = Boolean(document.thumbnailUrl) && !thumbFailed;
  const department = documentDepartment(document, departments);
  const confidence = documentConfidence(document);
  const { message } = documentReadiness(document);
  const title = documentTitle(document);

  function preview() {
    onSearchResultOpen?.();
    if (onPreview) onPreview();
    else setPreviewOpen(true);
  }

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-medium dark:border-gray-700 dark:bg-gray-800">
      <button
        type="button"
        onClick={preview}
        aria-label={`Preview ${title}`}
        className="relative m-[3px] mb-0 block h-[84px] shrink-0 overflow-hidden rounded-t-[11px] bg-primary-50 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:bg-gray-900"
      >
        {showThumbnail ? (
          // E13.3: a picture of the file (first page, first slide, the image, a video frame).
          // eslint-disable-next-line @next/next/no-img-element -- an authenticated API image, not a static asset
          <img
            src={document.thumbnailUrl}
            alt=""
            loading="lazy"
            onError={() => setThumbFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
        ) : null}
        <span className={cn("absolute left-4 top-3.5 max-w-[calc(100%-2rem)] truncate rounded-[6px] bg-white px-[7px] py-[3px] text-[10.5px] font-semibold leading-[13px] shadow-soft dark:bg-gray-800", TEXT_TONES[department.tone])}>
          {department.name}
        </span>
      </button>

      <div className="relative -mt-6 flex flex-1 flex-col gap-2.5 px-4 pb-4">
        <FileBadge document={document} className="h-12 w-12 rounded-lg border border-gray-100 bg-white text-[11px] shadow-medium dark:border-gray-600 dark:bg-gray-700" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-section font-semibold text-gray-900 dark:text-gray-100" title={title}>{title}</h3>
            <AttentionMarker document={document} onClick={preview} />
          </div>
          <p className="mt-0.5 text-label text-gray-500 dark:text-gray-400">Uploaded {formatDay(document.createdAt)}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <LifecyclePill document={document} />
          <CategoryPill document={document} />
          {document.relatedDocumentCount > 0 ? <Pill tone="teal">{document.relatedDocumentCount} related</Pill> : null}
          {document.sourceProvider && document.sourceProvider !== "manual" ? <Pill tone="gray">{sourceLabel(document.sourceProvider)}</Pill> : null}
        </div>

        <div className="rounded-md bg-primary-50 px-3 py-[9px] dark:bg-primary-900/30">
          <TopicLabel document={document} orgId={orgId} className="gap-2" />
        </div>

        {confidence.pending ? (
          <div className="flex min-h-7 items-center justify-between gap-2 text-label text-gray-600 dark:text-gray-400">
            <span>Classification</span>
            {document.permissions?.classify ? (
              <button type="button" onClick={preview} className="font-semibold text-amber-700 hover:underline dark:text-amber-300">Pending · Classify now →</button>
            ) : <PendingPill />}
          </div>
        ) : (
          <div className="min-h-7">
            <div className="flex items-center justify-between text-label">
              <span className="text-gray-600 dark:text-gray-400">Classification confidence</span>
              <span className="font-semibold text-primary-600 dark:text-primary-300">{confidence.percent == null ? "—" : `${confidence.percent}%`}</span>
            </div>
            {confidence.percent == null ? null : <ConfidenceBar percent={confidence.percent} className="mt-2" />}
          </div>
        )}

        <MatchLink document={document} onSearchResultOpen={onSearchResultOpen} />
        {message ? <p className="line-clamp-2 text-xs text-gray-500 dark:text-gray-400" title={message}>{message}</p> : null}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 dark:border-gray-700">
          <StatusMenu document={document} actions={actions} />
          <div className="flex gap-1.5">
            <IconButton icon={Eye} label="Preview" onClick={preview} className={actionClass} />
            {hasFile(document) ? <IconButton icon={Download} label="Download" onClick={actions.download} busy={actions.pending === "download"} className={actionClass} /> : null}
            <Link
              href={`/document?id=${document.id}`}
              onClick={() => onSearchResultOpen?.()}
              aria-label="View details"
              title="Open the full document viewer to read, chat with, and summarize this document"
              className={cn(iconButtonClass, actionClass)}
            >
              <Info className="h-[15px] w-[15px]" aria-hidden />
            </Link>
            {orgId ? <IconButton icon={Tag} label="Tags" onClick={() => setTagsOpen(true)} className={actionClass} /> : null}
            <DocumentMenu document={document} orgId={orgId} actions={actions} className={actionClass} />
          </div>
        </div>
      </div>

      {orgId ? <TagsDialog document={document} orgId={orgId} open={tagsOpen} onClose={() => setTagsOpen(false)} /> : null}
      {onPreview ? null : (
        <Modal isOpen={previewOpen} onClose={() => setPreviewOpen(false)} size="xl">
          <ModalHeader><ModalTitle className="truncate pr-10">{title}</ModalTitle></ModalHeader>
          <ModalContent className="max-h-[80vh] overflow-y-auto px-0 pb-0">
            {previewOpen ? (
              <DocumentDetail document={document} orgId={orgId} departments={departments} onChange={onChange} onSearchResultOpen={onSearchResultOpen} />
            ) : null}
          </ModalContent>
        </Modal>
      )}
    </article>
  );
}
