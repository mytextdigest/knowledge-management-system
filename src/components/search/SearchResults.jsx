"use client";

import Link from "next/link";
import { CategoryPill, DepartmentPill, FileBadge, Pill } from "@/components/repository/DocumentParts";
import { snippet } from "@/lib/search/pageState.mjs";

export const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";

function Result({ result, query, departments, onOpen }) {
  const href = result.viewerUrl || (result.documentId ? `/document?id=${result.documentId}` : null);
  const document = {
    filename: result.filename,
    category: result.category,
    department: result.department ? departments.find((d) => d.name === result.department) || { name: result.department } : null,
  };
  const title = result.filename || "Document";
  return (
    <li className="flex items-start gap-3 px-4 py-4">
      <FileBadge document={document} />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold leading-[18px] text-gray-900 dark:text-gray-100">
          {href ? (
            <Link href={href} onClick={onOpen} title={title} className="block truncate rounded hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-primary-300">{title}</Link>
          ) : <span className="block truncate">{title}</span>}
        </h3>
        <p className="mt-1 line-clamp-3 break-words text-sm text-gray-600 dark:text-gray-300">
          {snippet(result.text || result.summary, query).map((part, i) =>
            part.match ? <mark key={i} className="rounded-sm bg-primary-50 px-0.5 font-medium text-primary-700 dark:bg-primary-900/50 dark:text-primary-200">{part.text}</mark> : part.text,
          )}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {document.department ? <DepartmentPill document={document} departments={departments} /> : null}
          {result.category ? <CategoryPill document={document} /> : null}
          {result.mayBeOutdated ? <Pill tone="amber">May be outdated</Pill> : null}
          {result.locator && href ? (
            <Link href={href} onClick={onOpen} className="ml-1 text-xs font-medium text-primary-600 hover:underline dark:text-primary-300">Matched at {result.locator} →</Link>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export default function SearchResults({ results, query, departments, onOpen }) {
  return (
    <section aria-label="Search results" className={panel}>
      <div className="flex flex-wrap items-baseline gap-x-2 border-b border-gray-100 px-4 py-3.5 dark:border-gray-700">
        <h2 className="text-section font-semibold text-gray-900 dark:text-gray-100">Best matches</h2>
        <p className="min-w-0 truncate text-label text-gray-500 dark:text-gray-400">{results.length} for “{query}”</p>
      </div>
      <ol className="divide-y divide-gray-100 dark:divide-gray-700">
        {results.map((result, i) => (
          <Result key={`${result.chunkId || result.documentId}-${i}`} result={result} query={query} departments={departments} onOpen={() => onOpen(result.documentId, i + 1)} />
        ))}
      </ol>
    </section>
  );
}

export function ResultsLoading() {
  return (
    <div role="status" aria-label="Searching" className={`${panel} divide-y divide-gray-100 dark:divide-gray-700`}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex gap-3 p-4">
          <span className="h-9 w-9 shrink-0 animate-pulse rounded-md bg-gray-100 dark:bg-gray-700" />
          <div className="flex-1 space-y-2">
            <span className="block h-3.5 w-1/3 animate-pulse rounded bg-gray-100 dark:bg-gray-700" />
            <span className="block h-3 w-5/6 animate-pulse rounded bg-gray-100 dark:bg-gray-700" />
            <span className="block h-3 w-2/3 animate-pulse rounded bg-gray-100 dark:bg-gray-700" />
          </div>
        </div>
      ))}
    </div>
  );
}
