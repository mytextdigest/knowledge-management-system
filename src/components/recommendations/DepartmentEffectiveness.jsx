"use client";

import Link from "next/link";

const panel = "rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800";
const bar = "animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-gray-700";

/** For department admins: how recommendations did in the last 30 days. `data` is null while loading. */
export default function DepartmentEffectiveness({ data }) {
  const stats = [
    ["Recommendation impressions · 30d", data?.totalImpressions],
    ["Documents recommended", data?.totalDocumentsRecommended],
    ["Zero-click documents", data?.zeroClickThroughCount],
  ];
  return (
    <div className="space-y-4" aria-busy={!data}>
      <dl className="grid gap-4 sm:grid-cols-3">
        {stats.map(([label, value]) => (
          <div key={label} className={`${panel} p-[18px]`}>
            <dt className="text-label font-semibold text-gray-600 dark:text-gray-400">{label}</dt>
            <dd className="mt-1 text-stat font-bold text-gray-900 dark:text-gray-100">{data ? (value || 0).toLocaleString("en-US") : <span className={`${bar} block h-6 w-12`} />}</dd>
          </div>
        ))}
      </dl>
      {data?.items?.length ? (
        <section className={`${panel} p-5`}>
          <h2 className="text-section font-semibold text-gray-900 dark:text-gray-100">Most recommended documents · 30d</h2>
          <ul className="mt-2">
            {data.items.map((item) => (
              <li key={item.documentId} className="flex items-center justify-between gap-3 border-t border-gray-200 py-2.5 text-sm first:border-t-0 dark:border-gray-700">
                <Link href={`/document?id=${encodeURIComponent(item.documentId)}`} title={item.filename} className="min-w-0 truncate font-medium text-gray-900 hover:text-primary-600 hover:underline dark:text-gray-100 dark:hover:text-primary-300">{item.filename}</Link>
                <span className="shrink-0 text-label text-gray-500 dark:text-gray-400">{item.impressions} shown · {item.engagements} opened</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
