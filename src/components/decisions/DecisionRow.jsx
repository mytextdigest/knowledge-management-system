"use client";

import Link from "next/link";
import { CalendarDays, Clock4, Eye, FileText, Link2, MoreVertical, PencilLine, Scale } from "lucide-react";
import { SparkleIcon } from "@/components/layout/NavIcons";
import { iconButtonClass, Pill } from "@/components/repository/DocumentParts";
import { documentDepartment, formatDay, tone } from "@/components/repository/documentDisplay";
import Popover, { menuItemClass } from "@/components/ui/Popover";
import { decisionDate, STATUS_STYLE } from "@/lib/decisionList.mjs";
import { STATUS_LABELS } from "@/lib/decisionStatus";
import { cn } from "@/lib/utils";

const button = "inline-flex h-8 min-w-0 items-center gap-1.5 rounded-md px-[11px] text-label focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const softButton = cn(button, "bg-primary-50 font-semibold text-primary-600 hover:bg-primary-100 dark:bg-primary-900/40 dark:text-primary-300 dark:hover:bg-primary-900/60");
export const outlineButton = cn(button, "border border-gray-200 bg-white font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700");

export function StatusPill({ status }) {
  const style = STATUS_STYLE[status] || STATUS_STYLE.active;
  return <Pill tone={style.tone} dot={style.dot} className="shrink-0">{STATUS_LABELS[status] || status}</Pill>;
}

/** Amber box: what was learned, or why the outcome changed. */
export function NoteBox({ title, children }) {
  return (
    <div className="flex w-full items-start gap-2.5 rounded-md bg-amber-50 px-3 py-2.5 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
      <SparkleIcon className="mt-px h-3.5 w-3.5 shrink-0" />
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-semibold">{title}</p>
        <div className="whitespace-pre-line break-words text-label text-amber-900 dark:text-amber-200">{children}</div>
      </div>
    </div>
  );
}

function reviewNote({ status, reviewedAt }) {
  if (!reviewedAt) return "Not reviewed yet";
  return `${status === "active" ? "Reviewed" : STATUS_LABELS[status]} ${formatDay(reviewedAt)}`;
}

/** One decision: what was decided and why, what came of it, and what can be done with it. */
export default function DecisionRow({ decision, departments, onOpen, onLesson, onCopyLink }) {
  const { lesson, reviewedBy, status } = decision;
  const department = documentDepartment({ department: decision.departmentId ? { id: decision.departmentId, name: decision.departmentName } : null }, departments);
  const [dateLabel, date] = decisionDate(decision);
  const meta = "inline-flex min-w-0 items-center gap-[5px]";

  return (
    <li className="flex items-start gap-4 border-t border-gray-200 p-5 dark:border-gray-700">
      <span className={cn("hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:flex", tone(STATUS_STYLE[status]?.tone))} aria-hidden>
        <Scale className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 break-words text-section font-semibold text-gray-900 dark:text-gray-100">{decision.statement}</h3>
          <StatusPill status={status} />
        </div>
        {decision.rationale ? <p className="line-clamp-3 break-words text-[13px] leading-[19px] text-gray-500 dark:text-gray-400">{decision.rationale}</p> : null}
        {decision.statusNote && status !== "active" ? <NoteBox title={`Why it was ${status}`}>{decision.statusNote}</NoteBox> : null}
        {lesson ? <NoteBox title={lesson.status === "published" ? "Lesson learned" : "Lesson learned · draft, not published yet"}>{lesson.whatHappened}</NoteBox> : null}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-label text-gray-500 dark:text-gray-400">
          <Pill tone={department.tone} className="rounded-[6px] px-[7px]" title={department.name}>{department.name}</Pill>
          {decision.projectName ? <span className="max-w-56 truncate font-medium text-gray-700 dark:text-gray-200">{decision.projectName}</span> : null}
          <span className={meta}><CalendarDays className="h-[13px] w-[13px] shrink-0" aria-hidden /> {dateLabel} {formatDay(date)}</span>
          {reviewedBy ? (
            <span className={meta} title={`Reviewed by ${reviewedBy}`}>
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-primary-600 text-[8px] font-semibold uppercase text-white" aria-hidden>{reviewedBy[0]}</span>
              <span className="sr-only">Reviewed by</span> <span className="truncate">{reviewedBy}</span>
            </span>
          ) : null}
          <span className={cn(meta, "font-medium sm:ml-auto")}><Clock4 className="h-[13px] w-[13px] shrink-0" aria-hidden /> {reviewNote(decision)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpen} className={softButton} aria-label={`View rationale: ${decision.statement}`}>
            <Eye className="h-3.5 w-3.5" aria-hidden /> View rationale
          </button>
          <Link href={`/document?id=${encodeURIComponent(decision.documentId)}`} className={cn(outlineButton, "max-w-60")} title={`Decided in ${decision.filename || "a document"}`}>
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="truncate">{decision.filename || "Source document"}</span>
          </Link>
          {lesson?.canEdit || decision.canAddLesson ? (
            <button type="button" onClick={() => onLesson(lesson?.canEdit ? lesson : null)} className={outlineButton}>
              <SparkleIcon className="h-3.5 w-3.5" /> {lesson?.canEdit ? "Edit lesson" : "Add lesson"}
            </button>
          ) : null}
          <Popover role="menu" label={`More actions for ${decision.statement}`} title="More actions" className={cn(iconButtonClass, "h-8 w-8 rounded-md")} panelClassName="min-w-44 py-1" trigger={<MoreVertical className="h-[15px] w-[15px]" aria-hidden />}>
            {(close) => (
              <>
                {decision.canReview ? (
                  <button type="button" className={menuItemClass} onClick={() => { close(); onOpen(); }}><PencilLine className="h-4 w-4 text-gray-500" aria-hidden /> Change outcome</button>
                ) : null}
                <button type="button" className={menuItemClass} onClick={() => { close(); onCopyLink(); }}><Link2 className="h-4 w-4 text-gray-500" aria-hidden /> Copy link</button>
              </>
            )}
          </Popover>
        </div>
      </div>
    </li>
  );
}
