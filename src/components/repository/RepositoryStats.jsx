import { Book, Clock4, SquareCheck, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

const shortDay = (value) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** The four numbers over every document the person can browse. `stats` is null while loading. */
export default function RepositoryStats({ stats, canReview = false }) {
  const cards = [
    { label: "Total documents", icon: Book, value: stats?.total, note: stats && `${stats.categories} ${stats.categories === 1 ? "category" : "categories"}` },
    { label: "Classified", icon: SquareCheck, value: stats?.classified, note: stats?.averageConfidence != null && `avg ${Math.round(stats.averageConfidence * 100)}%` },
    { label: "Pending review", icon: Clock4, value: stats?.pendingReview, note: stats?.pendingReview > 0 && (canReview ? "needs action" : "to be classified"), attention: canReview },
    { label: "Added this week", icon: TrendingUp, value: stats?.addedThisWeek, note: stats && `since ${shortDay(stats.since)}` },
  ];
  return (
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy={!stats}>
      {cards.map(({ label, icon: Icon, value, note, attention }) => (
        <div key={label} className="flex min-w-0 items-center gap-4 rounded-[12px] border border-gray-200 bg-white p-[18px] dark:border-gray-700 dark:bg-gray-800">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300" aria-hidden>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <dt className="truncate text-label font-semibold text-gray-600 dark:text-gray-400">{label}</dt>
            <dd className="flex items-baseline gap-2 whitespace-nowrap">
              {stats ? (
                <span className="text-stat font-bold text-gray-900 dark:text-gray-100">{value.toLocaleString("en-US")}</span>
              ) : (
                <span className="my-1 h-5 w-10 animate-pulse rounded bg-gray-100 dark:bg-gray-700" />
              )}
              {note ? <span className={cn("truncate text-xs font-semibold", attention ? "text-orange-600 dark:text-orange-400" : "text-primary-600 dark:text-primary-300")}>{note}</span> : null}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
