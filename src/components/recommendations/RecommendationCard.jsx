"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Bookmark, Eye, History, RefreshCw, Search, ThumbsDown, ThumbsUp, TrendingUp } from "lucide-react";
import { Follow } from "@/components/discovery/Discovery";
import { GraphIcon } from "@/components/layout/NavIcons";
import { FileBadge, IconButton, iconButtonClass, Pill } from "@/components/repository/DocumentParts";
import { documentDepartment, TEXT_TONES } from "@/components/repository/documentDisplay";
import { KINDS } from "@/lib/recommendationFeed.mjs";
import { cn } from "@/lib/utils";

const ICONS = { conflict: AlertTriangle, updated: RefreshCw, saved: Bookmark, related: GraphIcon, work: History, topic: Search, trending: TrendingUp, popular: Eye };
const actionClass = "h-8 w-8 rounded-md";

/** One recommended document: what it is, why it is here, and what to do with it. `onVote` null hides the thumbs. */
export default function RecommendationCard({ item, orgId, departments, voting, onVote }) {
  const kind = KINDS[item.kind];
  const Icon = ICONS[item.kind];
  const department = documentDepartment({ department: item.departmentId ? { id: item.departmentId, name: item.departmentName } : null }, departments);
  const dismissed = item.vote === "down";
  const vote = (value) => onVote(item, item.vote === value ? null : value);

  return (
    <li className="flex min-w-0 flex-col items-start gap-3.5 rounded-xl border border-gray-200 bg-white p-[18px] dark:border-gray-700 dark:bg-gray-800">
      <div className={cn("flex w-full items-center gap-3", dismissed && "opacity-50")}>
        <FileBadge document={item} className="h-11 w-11 rounded-lg border border-gray-100 bg-white shadow-medium dark:border-gray-700 dark:bg-gray-900" />
        <div className="min-w-0">
          <h3 className="truncate text-section font-semibold text-gray-900 dark:text-gray-100" title={item.filename}>{item.filename}</h3>
          <p className={cn("truncate text-xs font-medium", TEXT_TONES[department.tone])}>{department.name}</p>
        </div>
      </div>
      <p className="line-clamp-4 flex-1 text-[13px] leading-[19px] text-gray-500 dark:text-gray-400" title={item.reason} aria-live="polite">
        {dismissed ? "You won't get this recommendation again." : item.reason}
      </p>
      {kind ? (
        <Pill tone={kind.tone} className={cn(dismissed && "opacity-50")}>
          <span className="inline-flex items-center gap-[5px]"><Icon className="h-3 w-3 shrink-0" aria-hidden /> {kind.label}</span>
        </Pill>
      ) : null}
      <div className="flex w-full items-center gap-1.5 border-t border-gray-200 pt-3.5 dark:border-gray-700">
        <Link
          href={`/document?id=${encodeURIComponent(item.documentId)}`}
          aria-label={`Open ${item.filename}`}
          className="mr-auto inline-flex h-8 items-center gap-1.5 rounded-md bg-primary-50 px-[11px] text-label font-semibold text-primary-600 hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-primary-900/40 dark:text-primary-300 dark:hover:bg-primary-900/60"
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden /> Open
        </Link>
        <Follow orgId={orgId} targetType="document" targetId={item.documentId} label={item.filename} iconOnly compact className={cn(iconButtonClass, actionClass, "aria-pressed:border-primary-600 aria-pressed:text-primary-600 dark:aria-pressed:text-primary-300")} />
        {onVote ? (
          <>
            <IconButton icon={ThumbsUp} label={item.vote === "up" ? "Remove thumbs up" : "Useful: rank this higher"} aria-pressed={item.vote === "up"} disabled={voting} onClick={() => vote("up")} className={cn(actionClass, item.vote === "up" && "border-green-700 bg-green-50 text-green-700 dark:border-green-300 dark:bg-green-900/40 dark:text-green-300")} />
            <IconButton icon={ThumbsDown} label={dismissed ? "Undo: recommend this again" : "Not useful: don't recommend this again"} aria-pressed={dismissed} disabled={voting} onClick={() => vote("down")} className={cn(actionClass, dismissed && "border-red-600 bg-red-50 text-red-600 dark:border-red-300 dark:bg-red-900/40 dark:text-red-300")} />
          </>
        ) : null}
      </div>
    </li>
  );
}
