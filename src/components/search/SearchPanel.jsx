"use client";

import { ChevronDown, Layers, Search } from "lucide-react";
import { SparkleIcon } from "@/components/layout/NavIcons";
import { controlClass } from "@/components/repository/RepositoryFilters";
import { SEARCH_MODES } from "@/lib/search/modes.mjs";
import { cn } from "@/lib/utils";

/** The search box, where to search, and how. */
export default function SearchPanel({ input, onInputChange, onSubmit, scope, onScopeChange, scopeLocked, mode, onModeChange }) {
  const hint = SEARCH_MODES.find(([key]) => key === mode)[2];
  return (
    <form
      role="search"
      onSubmit={(e) => { e.preventDefault(); onSubmit(input.trim()); }}
      className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex h-12 min-w-0 flex-1 basis-full items-center gap-2.5 rounded-lg border border-gray-300 bg-white px-3.5 focus-within:ring-2 focus-within:ring-ring sm:basis-64 dark:border-gray-600 dark:bg-gray-900">
          <SparkleIcon className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-300" />
          <input
            type="search"
            aria-label="Search query"
            placeholder="Ask or search, e.g. transformer maintenance"
            required
            maxLength={2000}
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-nav text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
          />
        </div>
        <span className="relative inline-flex w-[170px]" title={scopeLocked ? "The department filter decides where to search" : undefined}>
          <Layers className="pointer-events-none absolute left-3.5 top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-gray-600 dark:text-gray-300" aria-hidden />
          <select aria-label="Search scope" value={scope} onChange={(e) => onScopeChange(e.target.value)} disabled={scopeLocked} className={cn(controlClass, "w-full appearance-none truncate pl-[37px] pr-9 disabled:opacity-60")}>
            <option value="organization">Organization</option>
            <option value="department">My departments</option>
            <option value="personal">Personal</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" aria-hidden />
        </span>
        <button type="submit" className="inline-flex h-12 items-center gap-2 rounded-lg bg-primary-600 px-[18px] text-sm font-semibold text-white hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          <Search className="h-4 w-4" aria-hidden /> Search
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <span id="search-mode" className="text-overline uppercase text-(--overline)">Mode</span>
        <div role="group" aria-labelledby="search-mode" className="flex gap-0.5 rounded-lg bg-gray-200/70 p-[3px] dark:bg-gray-900">
          {SEARCH_MODES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => onModeChange(key)}
              className={cn(
                "h-8 rounded-md px-3.5 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                mode === key
                  ? "bg-white font-semibold text-primary-600 shadow-soft dark:bg-gray-700 dark:text-primary-300"
                  : "font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-label text-gray-500 dark:text-gray-400" aria-live="polite">{hint}</p>
      </div>
    </form>
  );
}
