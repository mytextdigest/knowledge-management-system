"use client";

// Small pieces of a repository document shared by the table, the cards and the split view.
import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, ExternalLink, Info, Loader2, MoreVertical, Tag } from "lucide-react";
import { Follow } from "@/components/discovery/Discovery";
import { sourceLabel } from "@/components/documents/OpenInSourceLink";
import { GraphIcon } from "@/components/layout/NavIcons";
import DocumentTaggingPanel from "@/components/taxonomy/DocumentTaggingPanel";
import { Modal, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import Popover, { menuItemClass } from "@/components/ui/Popover";
import { allowedTransitions } from "@/lib/repository/listing.mjs";
import { cn } from "@/lib/utils";
import {
  attentionReasons, documentCategory, documentDepartment, documentLifecycle,
  documentReadiness, documentTitle, fileBadge, tone, TRANSITION_LABELS,
} from "./documentDisplay";

export const iconButtonClass =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-gray-100";

export function IconButton({ icon: Icon, label, busy = false, className, disabled, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled || busy} className={cn(iconButtonClass, className)} {...props}>
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Icon className="h-3.5 w-3.5" aria-hidden />}
    </button>
  );
}

export function Pill({ tone: name, dot, className, children, ...props }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-[5px] rounded-full px-[9px] py-[3px] text-pill font-medium", tone(name), className)} {...props}>
      {dot ? <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot)} aria-hidden /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

export function DepartmentPill({ document, departments }) {
  const { name, tone: color } = documentDepartment(document, departments);
  return <Pill tone={color} title={name}>{name}</Pill>;
}
export function CategoryPill({ document }) {
  const { name, tone: color } = documentCategory(document);
  return <Pill tone={color} title={name}>{name}</Pill>;
}
export function LifecyclePill({ document }) {
  const { name, tone: color, dot } = documentLifecycle(document);
  return <Pill tone={color} dot={dot}>{name}</Pill>;
}
export function PendingPill({ dot = true }) {
  return <Pill tone="amber" dot={dot ? "bg-amber-500" : null} title="Classification hasn't been confirmed yet">Pending</Pill>;
}

export function FileBadge({ document, className }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-50 text-[10px] font-bold text-primary-600 dark:bg-primary-900/40 dark:text-primary-300",
        className,
      )}
    >
      {fileBadge(document)}
    </span>
  );
}

export function ConfidenceBar({ percent, className }) {
  return (
    <span className={cn("block h-[5px] overflow-hidden rounded-full bg-track", className)} aria-hidden>
      <span className="block h-full rounded-full bg-primary-600 dark:bg-primary-400" style={{ width: `${percent}%` }} />
    </span>
  );
}

/** The document's topic; a link when it has a hub page. */
export function TopicLabel({ document, orgId, className, iconClassName }) {
  const { topic } = document;
  const hub = orgId && topic?.scope === "repository" && topic.id;
  const color = topic ? "text-primary-600 dark:text-primary-300" : "text-gray-400 dark:text-gray-500";
  const body = (
    <>
      <GraphIcon className={cn("h-3.5 w-3.5 shrink-0 text-primary-600 dark:text-primary-300", iconClassName)} />
      <span className="truncate">{topic?.name || "Not assigned yet"}</span>
    </>
  );
  const classes = cn("flex min-w-0 items-center gap-1.5 text-[13px] font-medium", color, className);
  return hub ? (
    <Link href={`/org/${encodeURIComponent(orgId)}/topics/${encodeURIComponent(topic.id)}`} title={topic.name} className={cn(classes, "hover:underline")}>
      {body}
    </Link>
  ) : (
    <span className={classes} title={topic?.name}>{body}</span>
  );
}

// E-9: where the search matched ("slide 7", "12:34"); opens it there.
export function MatchLink({ document, onSearchResultOpen, className }) {
  if (!document.match?.locator) return null;
  return (
    <Link
      href={document.match.viewerUrl}
      onClick={() => onSearchResultOpen?.()}
      className={cn("inline-flex max-w-full text-xs font-medium text-primary-600 hover:underline dark:text-primary-300", className)}
    >
      <span className="truncate">
        Matched at {document.match.locator}
        {document.match.recording ? ` in ${document.match.recording.filename}` : ""} →
      </span>
    </Link>
  );
}

/** Amber marker for documents with something to review; opens the preview, where the actions are. */
export function AttentionMarker({ document, onClick }) {
  const reasons = attentionReasons(document);
  if (!reasons.length) return null;
  const label = `${reasons.join(", ")}: open to review`;
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="shrink-0 rounded text-amber-500 hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

function TransitionItems({ document, actions, close }) {
  return allowedTransitions(document.lifecycle, document.permissions?.lifecycleRole).map((state) => (
    <button key={state} type="button" className={menuItemClass} disabled={actions.pending === "lifecycle"} onClick={() => { close(); actions.changeLifecycle(state); }}>
      {TRANSITION_LABELS[state] || state}
    </button>
  ));
}

const statusClass =
  "inline-flex h-[29px] items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 text-label font-medium text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";

/**
 * Processing state, and the lifecycle changes this person may make.
 * `label` shows a fixed text instead of the state ("Change status").
 */
export function StatusMenu({ document, actions, label }) {
  const { label: state, dot } = documentReadiness(document);
  const canChange = allowedTransitions(document.lifecycle, document.permissions?.lifecycleRole).length > 0;
  const text = (
    <>
      {label ? null : <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden />}
      {label || state}
    </>
  );
  if (!canChange) return label ? null : <span className={statusClass}>{text}</span>;
  return (
    <Popover
      role="menu"
      align="start"
      label={label || `${state}. Change status`}
      title="Change status"
      disabled={actions.pending === "lifecycle"}
      className={cn(statusClass, "hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 dark:hover:bg-gray-700")}
      panelClassName="min-w-40 py-1"
      trigger={
        <>
          {text}
          {actions.pending === "lifecycle"
            ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
            : <ChevronDown className="h-3 w-3 text-gray-500" aria-hidden />}
        </>
      }
    >
      {(close) => <TransitionItems document={document} actions={actions} close={close} />}
    </Popover>
  );
}

/** The "⋮" menu. `full` adds what the table has no room for: details, tags, status. */
export function DocumentMenu({ document, orgId, actions, onEditTags, onSearchResultOpen, full = false, className }) {
  const canFollow = orgId && document.topic?.scope === "repository" && document.topic.id;
  const transitions = full ? allowedTransitions(document.lifecycle, document.permissions?.lifecycleRole) : [];
  if (!full && !canFollow && !document.externalUrl) return null;
  return (
    <Popover
      role="menu"
      label={`More actions for ${documentTitle(document)}`}
      title="More actions"
      className={cn(iconButtonClass, className)}
      panelClassName="min-w-48 py-1"
      trigger={<MoreVertical className="h-3.5 w-3.5" aria-hidden />}
    >
      {(close) => (
        <>
          {full ? (
            <Link href={`/document?id=${document.id}`} onClick={() => onSearchResultOpen?.()} className={menuItemClass}>
              <Info className="h-4 w-4 text-gray-500" aria-hidden /> View details
            </Link>
          ) : null}
          {full && onEditTags ? (
            <button type="button" className={menuItemClass} onClick={() => { close(); onEditTags(); }}>
              <Tag className="h-4 w-4 text-gray-500" aria-hidden /> Edit tags
            </button>
          ) : null}
          {canFollow ? (
            <Follow orgId={orgId} targetType="topic" targetId={document.topic.id} label={`topic: ${document.topic.name || "Topic"}`} className={cn(menuItemClass, "max-w-72")} />
          ) : null}
          {document.externalUrl ? (
            <a href={document.externalUrl} target="_blank" rel="noopener noreferrer" className={menuItemClass} onClick={close}>
              <ExternalLink className="h-4 w-4 text-gray-500" aria-hidden /> Open in {sourceLabel(document.sourceProvider)}
            </a>
          ) : null}
          {transitions.length ? (
            <div role="group" aria-label="Change status" className="mt-1 border-t border-gray-100 pt-1 dark:border-gray-700">
              <p className="px-3 py-1 text-overline uppercase text-(--overline)">Change status</p>
              <TransitionItems document={document} actions={actions} close={close} />
            </div>
          ) : null}
        </>
      )}
    </Popover>
  );
}

export function TagsDialog({ document, orgId, open, onClose }) {
  return (
    <Modal isOpen={open} onClose={onClose} size="lg">
      <ModalHeader><ModalTitle className="truncate pr-10">Tags: {documentTitle(document)}</ModalTitle></ModalHeader>
      <ModalContent className="max-h-[70vh] overflow-y-auto">
        <DocumentTaggingPanel orgId={orgId} documentId={document.id} />
      </ModalContent>
    </Modal>
  );
}

/** A checkbox that can also show "some selected". */
export function SelectBox({ label, checked, indeterminate = false, onChange }) {
  const [box, setBox] = useState(null);
  useEffect(() => { if (box) box.indeterminate = indeterminate; }, [box, indeterminate]);
  return (
    <input
      ref={setBox}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="block h-4 w-4 cursor-pointer rounded border-gray-300 accent-primary-600"
    />
  );
}
