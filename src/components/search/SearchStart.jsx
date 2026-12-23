"use client";

import { ArrowRight, Bookmark, History, Search } from "lucide-react";

const MUTED = "text-sm text-gray-500 dark:text-gray-400";

function Shortcuts({ title, icon: Icon, rows, empty, onSelect }) {
  return (
    <section>
      <h3 className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.6px] text-(--overline)">{title}</h3>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.key}>
              <button type="button" onClick={() => onSelect(row)} className="group flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-gray-200 dark:hover:bg-gray-700/50">
                <Icon className="h-[15px] w-[15px] shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
                <span className="min-w-0 flex-1 truncate" title={row.label}>{row.label}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-gray-400 group-hover:text-primary-600 dark:group-hover:text-primary-300" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className={`px-2 py-2 ${MUTED}`}>{empty}</p>}
    </section>
  );
}

export function savedSearchLabel(saved, departments = []) {
  const department = departments.find((d) => d.id === saved.filters?.departmentId)?.name;
  return [saved.name, department, saved.notify ? "notify on" : "notify off"].filter(Boolean).join(" · ");
}

/** The page before a search. `recent` and `saved` are null until loaded. */
export default function SearchStart({ suggestions = [], recent, saved, departments, onSearch, onRunSaved }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-col items-center gap-3 py-7 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300" aria-hidden>
          <Search className="h-6 w-6" />
        </span>
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Search your organization’s knowledge</h2>
        <p className={`max-w-[520px] ${MUTED}`}>
          Results and facet counts appear here. Start with a question{suggestions.length ? ", a keyword, or one of these:" : " or a keyword."}
        </p>
        {suggestions.length ? (
          <div className="flex max-w-full flex-wrap justify-center gap-2">
            {suggestions.map((text) => (
              <button key={text} type="button" onClick={() => onSearch(text)} className="inline-flex max-w-full items-center gap-[5px] rounded-full bg-primary-50 px-3 py-1.5 text-label font-medium text-primary-600 hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-primary-900/40 dark:text-primary-300 dark:hover:bg-primary-900/60">
                <Search className="h-3 w-3 shrink-0" aria-hidden /> <span className="truncate">{text}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {recent && saved ? (
        <div className="grid gap-6 border-t border-gray-100 pt-5 md:grid-cols-2 dark:border-gray-700">
          <Shortcuts title="Recent searches" icon={History} rows={recent.map((q) => ({ key: q, label: q }))} empty="Your searches will appear here." onSelect={(row) => onSearch(row.label)} />
          <Shortcuts title="Saved searches" icon={Bookmark} rows={saved.map((s) => ({ key: s.id, label: savedSearchLabel(s, departments) }))} empty="Save a search in the Knowledge Repository to run it from here." onSelect={(row) => onRunSaved(row.key)} />
        </div>
      ) : null}
    </section>
  );
}
