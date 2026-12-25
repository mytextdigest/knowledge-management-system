import { CircleCheck, Clock4, History, Scale } from "lucide-react";
import { TEXT_TONES, tone } from "@/components/repository/documentDisplay";
import { cn } from "@/lib/utils";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The numbers above the list. `summary` is null while loading; `pending` is null for people who can't review. */
export default function DecisionStats({ summary, pending }) {
  const changed = summary ? summary.reversed + summary.superseded : 0;
  const cards = [
    { label: "Decisions logged", icon: Scale, tone: "blue", value: summary?.total, note: summary?.departments > 0 && plural(summary.departments, "department") },
    { label: "Still active", icon: CircleCheck, tone: "green", value: summary?.active, note: summary?.total > 0 && `${Math.round((summary.active / summary.total) * 100)}% of decisions` },
    { label: "Reversed or superseded", icon: History, tone: "amber", value: changed, note: summary?.withLesson > 0 && `${plural(summary.withLesson, "decision")} with a lesson` },
    ...(pending === null ? [] : [{ label: "Pending review", icon: Clock4, tone: "red", value: pending, note: pending > 0 && "needs action" }]),
  ];
  return (
    <dl className={cn("grid gap-4 sm:grid-cols-2", cards.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")} aria-busy={!summary}>
      {cards.map(({ label, icon: Icon, tone: color, value, note }) => (
        <div key={label} className="flex min-w-0 items-center gap-4 rounded-[12px] border border-gray-200 bg-white p-[18px] dark:border-gray-700 dark:bg-gray-800">
          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg", tone(color))} aria-hidden>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <dt className="truncate text-label font-semibold text-gray-600 dark:text-gray-400">{label}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-2">
              {summary ? <span className="text-stat font-bold text-gray-900 dark:text-gray-100">{value.toLocaleString("en-US")}</span> : <span className="my-1 h-5 w-10 animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-gray-700" />}
              {summary && note ? <span className={cn("text-xs font-semibold", TEXT_TONES[color])}>{note}</span> : null}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
