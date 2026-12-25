"use client";

import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { softButton } from "@/components/decisions/DecisionRow";
import { FileBadge, Pill } from "@/components/repository/DocumentParts";
import { documentTitle, formatDay } from "@/components/repository/documentDisplay";
import { dueIn, outcome } from "@/lib/taskList.mjs";
import { cn } from "@/lib/utils";

/** What a row says for an approval and for a periodic review. */
function describe(tab, task) {
  const open = task.status === "pending";
  if (tab === "reviews") {
    const about = `${task.policy?.name || "Periodic review"}${open && task.escalatedAt ? " · escalated" : ""}`;
    return open
      ? { about, date: `Due ${formatDay(task.dueAt)}`, pill: dueIn(task.dueAt), action: "Start review" }
      : { about, date: formatDay(task.completedAt || task.dueAt), pill: outcome(task.status), note: task.note };
  }
  const { definition, submittedBy, targetLifecycle } = task.instance;
  const about = [definition.name, task.stage.name, submittedBy ? `from ${submittedBy.name || submittedBy.email}` : null].filter(Boolean).join(" · ");
  const request = definition.kind === "decommission" ? (targetLifecycle === "archived" ? "To archive" : "To retire") : "To publish";
  return open
    ? { about, date: `Assigned ${formatDay(task.createdAt)}`, pill: { label: request, tone: "blue", dot: "bg-primary-600" }, action: "Review" }
    : { about, date: formatDay(task.decidedAt || task.createdAt), pill: outcome(task.status), note: task.decisions?.[0]?.comment };
}

export default function TaskRow({ tab, task, onOpen }) {
  const { document } = task;
  const { about, date, pill, action, note } = describe(tab, task);
  const name = documentTitle(document);
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-gray-200 px-5 py-3.5 first:border-t-0 dark:border-gray-700">
      <FileBadge document={document} className="h-10 w-10 rounded-lg border border-gray-200 bg-white text-[10.5px] shadow-soft dark:border-gray-700 dark:bg-gray-900" />
      <div className="min-w-0 flex-1 basis-48 space-y-0.5">
        {document.deletedAt ? (
          <p className="break-words text-nav font-semibold text-gray-500 dark:text-gray-400">{name} <span className="font-normal">(deleted)</span></p>
        ) : (
          <Link href={`/document?id=${encodeURIComponent(document.id)}`} className="block break-words text-nav font-semibold text-gray-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-gray-100">{name}</Link>
        )}
        <p className="break-words text-label text-gray-500 dark:text-gray-400">{about}</p>
        {note ? <p className="line-clamp-2 break-words text-label text-gray-700 dark:text-gray-300" title={note}>“{note}”</p> : null}
      </div>
      <div className="flex w-full flex-wrap items-center gap-x-3.5 gap-y-2 pl-[54px] sm:w-auto sm:pl-0">
        <span className="inline-flex items-center gap-1.5 text-label font-medium text-gray-700 dark:text-gray-300">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden /> {date}
        </span>
        <Pill tone={pill.tone} dot={pill.dot} className="text-xs">{pill.label}</Pill>
        {action ? <button type="button" onClick={onOpen} aria-label={`${action}: ${name}`} className={cn(softButton, "ml-auto sm:ml-0")}>{action}</button> : null}
      </div>
    </li>
  );
}
