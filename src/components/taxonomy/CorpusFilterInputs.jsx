"use client";

// The Knowledge Search page's filters. Every control is a picker, never a raw ID box.
import { useId } from "react";
import { Layers } from "lucide-react";
import { controlClass, FILE_TYPES, Select, SOURCES } from "@/components/repository/RepositoryFilters";
import { cn } from "@/lib/utils";

const LIFECYCLES = [["published", "Published"], ["in_review", "In review"], ["archived", "Archived"]];

function Field({ label, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-overline uppercase text-(--overline)" aria-hidden>{label}</span>
      {children}
    </div>
  );
}

function DateInput({ label, value, ...props }) {
  return (
    <Field label={label}>
      <input
        type="date"
        aria-label={`Uploaded ${label.toLowerCase()}`}
        value={value || ""}
        className={cn(controlClass, "w-full min-w-0 px-3 dark:[color-scheme:dark]", value ? "border-primary-600 font-medium text-primary-600 dark:border-primary-400 dark:text-primary-300" : "text-gray-400 dark:text-gray-500")}
        {...props}
      />
    </Field>
  );
}

/** `facetCount`: taxonomy facets chosen elsewhere on the page; Reset all clears them too. */
export default function CorpusFilterInputs({ value, onChange, onReset, facetCount = 0, userId = null, departments = [] }) {
  const heading = useId();
  const set = (key) => (v) => onChange({ ...value, [key]: v });
  const applied = Object.values(value).filter(Boolean).length + facetCount;
  const otherOwner = value.ownerId && value.ownerId !== userId;
  const select = (label, key, all, options) => (
    <Field label={label}>
      <Select label={label} all={all} value={value[key]} onChange={set(key)} options={options} className="w-full" />
    </Field>
  );
  return (
    <section aria-labelledby={heading} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="h-[15px] w-[15px] text-gray-700 dark:text-gray-300" aria-hidden />
          <h2 id={heading} className="text-nav font-semibold text-gray-900 dark:text-gray-100">Filters</h2>
          <span className={cn("rounded-full px-[9px] py-[3px] text-pill font-medium", applied ? "bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300" : "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300")}>
            {applied} applied
          </span>
        </div>
        <button type="button" onClick={onReset} disabled={!applied} className="rounded text-label font-semibold text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:hover:no-underline dark:text-primary-300">
          Reset all
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-7">
        {select("Department", "departmentId", "All departments", departments.map((d) => [d.id, d.name]))}
        {select("Source system", "sourceProvider", "All sources", SOURCES)}
        {select("Owner", "ownerId", "Anyone", [...(userId ? [[userId, "Owned by me"]] : []), ...(otherOwner ? [[value.ownerId, "Selected person"]] : [])])}
        {select("File type", "fileType", "All types", FILE_TYPES)}
        {select("Lifecycle", "lifecycle", "All states", LIFECYCLES)}
        <DateInput label="From" value={value.dateFrom} max={value.dateTo || undefined} onChange={(e) => set("dateFrom")(e.target.value)} />
        <DateInput label="To" value={value.dateTo} min={value.dateFrom || undefined} onChange={(e) => set("dateTo")(e.target.value)} />
      </div>
    </section>
  );
}
