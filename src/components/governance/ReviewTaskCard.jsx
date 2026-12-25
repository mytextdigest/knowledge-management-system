"use client";

import { Pill } from "@/components/repository/DocumentParts";
import { documentTitle, formatDay } from "@/components/repository/documentDisplay";
import ReviewOutcomeForm from "@/components/tasks/ReviewOutcomeForm";
import { dueIn } from "@/lib/taskList.mjs";

// B-18 (E25): the viewer's periodic review of the document they are reading.
// "Still valid" resets the review date; "Needs update" sends the document back
// to draft for its owner; "Recommend retiring" asks the owner to start a
// decommission. A reason is required for the last two.
export default function ReviewTaskCard({ orgId, review, onDone }) {
  const due = dueIn(review.dueAt);
  const { document } = review;
  return (
    <article className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-section font-semibold text-gray-900 dark:text-gray-100">{documentTitle(document)}</h3>
          <p className="text-label text-gray-500 dark:text-gray-400">
            {review.policy?.name || "Periodic review"} · due {formatDay(review.dueAt)}{review.escalatedAt ? " · escalated" : ""}
          </p>
          {document.lifecycleSuggestion === "archived" ? (
            <p className="text-label text-amber-700 dark:text-amber-300">May be outdated{document.lifecycleSuggestionReason ? `: ${document.lifecycleSuggestionReason}` : ""}</p>
          ) : null}
        </div>
        <Pill tone={due.tone} dot={due.dot}>{due.label}</Pill>
      </div>
      <ReviewOutcomeForm orgId={orgId} review={review} onDone={onDone} />
    </article>
  );
}
