"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Documents per category; choosing one filters by it, choosing it again clears it. */
export function CategoryChips({ categories, total, value, onChange, small = false }) {
  const all = categories.length ? categories.reduce((sum, c) => sum + c.count, 0) : total;
  const chips = [["", "All", all], ...categories.map((c) => [c.name, c.name, c.count])];
  if (value && !categories.some((c) => c.name === value)) chips.push([value, value, total]);
  return (
    <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
      {chips.map(([key, name, count]) => {
        const active = (value || "") === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? "" : key)}
            className={cn(
              "rounded-full font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 dark:focus-visible:ring-offset-gray-800",
              small ? "px-2.5 py-1 text-xs" : "px-[11px] py-[5px] text-label leading-[15px]",
              active
                ? "bg-primary-600 font-semibold text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600",
            )}
          >
            {name} · {count}
          </button>
        );
      })}
    </div>
  );
}

/** Page numbers around the current one; null marks a gap. */
export function pageWindow(page, totalPages) {
  const wanted = [1, page - 1, page, page + 1, totalPages].filter((p) => p >= 1 && p <= totalPages);
  const pages = [...new Set(wanted)].sort((a, b) => a - b);
  return pages.flatMap((p, i) => (i && p - pages[i - 1] > 1 ? [null, p] : [p]));
}

const pageClass = "flex h-[30px] min-w-[30px] items-center justify-center rounded-md border px-1.5 text-label focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";
const idle = "border-gray-200 bg-white text-gray-600 enabled:hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:enabled:hover:bg-gray-700";

export function Pagination({ page, totalPages, pageSize, total, count, onPageChange, compact = false, noun = "document" }) {
  const first = (page - 1) * pageSize + 1;
  return (
    <nav aria-label="Pages" className={cn("flex flex-wrap items-center justify-between gap-3", compact ? "pt-2" : "px-4 py-3")}>
      <p className="text-label text-gray-500 dark:text-gray-400">
        {compact ? `${first}–${first + count - 1} of ${total}` : `Showing ${first}–${first + count - 1} of ${total} ${total === 1 ? noun : `${noun}s`}`}
      </p>
      <div className="flex gap-1">
        <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className={cn(pageClass, idle)}>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
        </button>
        {pageWindow(page, totalPages).map((p, i) =>
          p === null ? (
            <span key={`gap-${i}`} className="flex h-[30px] w-4 items-center justify-center text-gray-400" aria-hidden>…</span>
          ) : (
            <button
              key={p}
              type="button"
              aria-label={`Page ${p}`}
              aria-current={p === page ? "page" : undefined}
              onClick={() => onPageChange(p)}
              className={cn(pageClass, p === page ? "border-primary-600 bg-primary-600 font-semibold text-white" : idle)}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" aria-label="Next page" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} className={cn(pageClass, idle)}>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </nav>
  );
}
