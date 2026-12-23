"use client";

import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown, LayoutGrid, List } from "lucide-react";
import { SparkleIcon } from "@/components/layout/NavIcons";
import Popover from "@/components/ui/Popover";
import { CATEGORIES, SORTS, UNCATEGORIZED } from "@/lib/repository/listing.mjs";
import { cn } from "@/lib/utils";
import { formatDay } from "./documentDisplay";

export const controlClass =
  "inline-flex h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3.5 text-sm text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800";

export const FILE_TYPES = [
  ["pdf", "PDF"], ["spreadsheet", "Spreadsheet"], ["doc", "Word"], ["text", "Text"], ["slides", "PowerPoint"],
  ["recording", "Recording"], ["image", "Image"], ["asset", "Written from a template"],
];
const LIFECYCLES = [
  ["published", "Published"], ["draft", "Draft"], ["in_review", "In review"], ["archived", "Archived"],
  ["retired", "Retired"], ["suggested_review", "Needs lifecycle review"],
];
export const SOURCES = [["manual", "Uploaded in KMS"], ["sharepoint", "SharePoint"], ["servicenow", "ServiceNow"]];

export function Select({ label, value, onChange, all, options, className }) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select
        aria-label={label}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className={cn(controlClass, "w-full appearance-none truncate pr-9", value && "border-primary-600 font-medium text-primary-600 dark:border-primary-400 dark:text-primary-300")}
      >
        {all ? <option value="">{all}</option> : null}
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" aria-hidden />
    </span>
  );
}

function Labelled({ text, stacked, children }) {
  return (
    <div className={cn("flex", stacked ? "flex-col gap-1" : "items-center gap-2")}>
      <span className="text-overline uppercase text-(--overline)" aria-hidden>{text}</span>
      {children}
    </div>
  );
}

function dateLabel({ dateFrom, dateTo }) {
  if (dateFrom && dateTo) return `${formatDay(dateFrom)} – ${formatDay(dateTo)}`;
  if (dateFrom) return `From ${formatDay(dateFrom)}`;
  if (dateTo) return `Until ${formatDay(dateTo)}`;
  return "Any date";
}

function DateFilter({ filters, onChange, className }) {
  const active = filters.dateFrom || filters.dateTo;
  const inputClass = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";
  return (
    <Popover
      label={`Upload date: ${dateLabel(filters)}`}
      title="Upload date"
      className={cn(controlClass, active && "border-primary-600 font-medium text-primary-600 dark:border-primary-400 dark:text-primary-300", className)}
      panelClassName="w-64 p-4"
      trigger={<><CalendarDays className="h-[15px] w-[15px] shrink-0" aria-hidden /> <span className="truncate">{dateLabel(filters)}</span></>}
    >
      {(close) => (
        <div className="space-y-3 text-label">
          <label className="block space-y-1">
            <span className="font-medium text-gray-600 dark:text-gray-300">Uploaded from</span>
            <input type="date" className={inputClass} max={filters.dateTo || undefined} value={filters.dateFrom || ""} onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-gray-600 dark:text-gray-300">Uploaded to</span>
            <input type="date" className={inputClass} min={filters.dateFrom || undefined} value={filters.dateTo || ""} onChange={(e) => onChange({ ...filters, dateTo: e.target.value })} />
          </label>
          <div className="flex justify-between">
            <button type="button" disabled={!active} onClick={() => onChange({ ...filters, dateFrom: "", dateTo: "" })} className="font-medium text-primary-600 hover:underline disabled:opacity-40 dark:text-primary-300">Any date</button>
            <button type="button" onClick={close} className="font-semibold text-gray-700 hover:underline dark:text-gray-200">Done</button>
          </div>
        </div>
      )}
    </Popover>
  );
}

export function SearchBox({ value, onSearch, compact = false }) {
  const [text, setText] = useState(value || "");
  // Follow resets made elsewhere, without fighting the user's own typing.
  useEffect(() => setText(value || ""), [value]);
  return (
    <form
      role="search"
      onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()); }}
      className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-gray-300 bg-white pl-3.5 pr-1 focus-within:ring-2 focus-within:ring-ring dark:border-gray-600 dark:bg-gray-900", compact ? "h-10" : "h-[42px]")}
    >
      <SparkleIcon className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-300" />
      <input
        type="search"
        aria-label="Search by meaning"
        value={text}
        onChange={(e) => { setText(e.target.value); if (!e.target.value && value) onSearch(""); }}
        placeholder={compact ? "Search by meaning…" : "Search by meaning, e.g. 'vendor contracts renewed last quarter'"}
        title="Finds documents by meaning, not just exact words"
        className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
      />
      <button type="submit" className={cn("h-[34px] rounded-lg bg-primary-600 px-3.5 text-sm font-semibold text-white hover:bg-primary-700", compact && "sr-only")}>Search</button>
    </form>
  );
}

function ViewToggle({ view, onViewChange }) {
  return (
    <div role="group" aria-label="View" className="flex gap-0.5 rounded-lg bg-gray-200/70 p-[3px] dark:bg-gray-900">
      {[["cards", LayoutGrid, "Card view"], ["table", List, "Table view"]].map(([key, Icon, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={view === key}
          aria-label={label}
          title={label}
          onClick={() => onViewChange(key)}
          className={cn(
            "flex h-[34px] w-[34px] items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            view === key
              ? "bg-white text-primary-600 shadow-soft dark:bg-gray-700 dark:text-primary-300"
              : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100",
          )}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}

/**
 * The repository's search and filters. Also used by the department page
 * (hideDepartmentFilter, no source, sort or view). `stacked` is the narrow
 * version in the split view, without the search box.
 */
export default function RepositoryFilters({
  filters, departments = [], hideDepartmentFilter = false, onChange,
  userId, showSource = false, sort, activeSort, onSortChange, view, onViewChange, extra = null, stacked = false,
}) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value });
  const width = (w) => (stacked ? "w-full" : `w-full sm:w-auto ${w}`);
  const otherOwner = filters.ownerId && filters.ownerId !== userId;

  const selects = (
    <>
      {hideDepartmentFilter ? null : (
        <Select label="Department" all="All Departments" value={filters.departmentId} onChange={set("departmentId")} options={departments.map((d) => [d.id, d.name])} className={width("sm:max-w-[160px]")} />
      )}
      <Select label="Category" all="All Categories" value={filters.category} onChange={set("category")} options={[...CATEGORIES, UNCATEGORIZED].map((c) => [c, c])} className={width("sm:max-w-[146px]")} />
      <Select label="File type" all="All Types" value={filters.fileType} onChange={set("fileType")} options={FILE_TYPES} className={width("sm:max-w-[116px]")} />
      <Select label="Lifecycle" all="All Lifecycle States" value={filters.lifecycle} onChange={set("lifecycle")} options={LIFECYCLES} className={width("sm:max-w-[178px]")} />
      <DateFilter filters={filters} onChange={onChange} className={stacked ? "w-full" : "max-w-full"} />
    </>
  );
  const more = (
    <>
      {showSource ? (
        <Labelled text="Source" stacked={stacked}>
          <Select label="Source" all="All sources" value={filters.sourceProvider} onChange={set("sourceProvider")} options={SOURCES} className={stacked ? "w-full" : "max-w-[150px]"} />
        </Labelled>
      ) : null}
      {showSource && (userId || otherOwner) ? (
        <Labelled text="Owner" stacked={stacked}>
          <Select
            label="Owner" all="Anyone" value={filters.ownerId} onChange={set("ownerId")}
            options={[...(userId ? [[userId, "Owned by me"]] : []), ...(otherOwner ? [[filters.ownerId, "Selected person"]] : [])]}
            className={stacked ? "w-full" : "max-w-[150px]"}
          />
        </Labelled>
      ) : null}
      {onSortChange ? (
        <Labelled text="Sort by" stacked={stacked}><SortSelect sort={sort} activeSort={activeSort} searching={Boolean(filters.search)} onSortChange={onSortChange} className={stacked ? "w-full" : "w-[163px]"} /></Labelled>
      ) : null}
    </>
  );

  if (stacked) return <div className="grid grid-cols-2 items-end gap-2">{selects}{more}<div className="col-span-2 flex flex-wrap gap-2">{extra}</div></div>;

  return (
    <div className="space-y-3.5 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex w-full min-w-0 flex-1 basis-full xl:basis-[260px]"><SearchBox value={filters.search} onSearch={set("search")} /></div>
        {selects}
      </div>
      {showSource || onSortChange || extra || onViewChange ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">{more}{extra}</div>
          {onViewChange ? <ViewToggle view={view} onViewChange={onViewChange} /> : null}
        </div>
      ) : null}
    </div>
  );
}

/** `sort` is what the person chose ("" for the usual order), `activeSort` what the list came back in. */
function SortSelect({ sort, activeSort, searching, onSortChange, className }) {
  const usual = searching ? [["", activeSort === "newest" ? "Usual order" : "Best match"]] : [];
  const value = sort || (searching ? "" : "newest");
  return (
    <Select
      label="Sort by" value={value} className={className}
      onChange={(key) => onSortChange(!searching && key === "newest" ? "" : key)}
      options={[...usual, ...SORTS]}
    />
  );
}
export { SortSelect };
