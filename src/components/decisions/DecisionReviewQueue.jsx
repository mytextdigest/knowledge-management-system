"use client";

import { Check, X } from "lucide-react";
import { IconButton, Pill } from "@/components/repository/DocumentParts";
import { CERTAINTY_LABELS } from "@/lib/decisionStatus";
import { outlineButton, softButton, StatusPill } from "./DecisionRow";

const CERTAINTY_TONES = { confirmed: "green", likely: "amber", candidate: "gray" };

export function CertaintyPill({ certainty, explicitness }) {
  if (!certainty) return null;
  return (
    <Pill tone={CERTAINTY_TONES[certainty]} title="How sure KMS is that this is a decision">
      {CERTAINTY_LABELS[certainty] || certainty}{explicitness === "implicit" ? " · implicit" : ""}
    </Pill>
  );
}

/** Extracted decisions waiting for a reviewer (or rejected by one), by source document. */
export default function DecisionReviewQueue({ decisions, busy, onOpen, onReview }) {
  const groups = new Map();
  for (const d of decisions) groups.set(d.documentId, [...(groups.get(d.documentId) || []), d]);

  return [...groups.values()].map((items) => (
    <section key={items[0].documentId} aria-label={items[0].filename || "Untitled document"}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-5 py-2.5 dark:border-gray-700 dark:bg-gray-900/40">
        <h3 className="min-w-0 truncate text-label font-semibold text-gray-700 dark:text-gray-200">{items[0].filename || "Untitled document"}</h3>
        {items[0].status === "pending" && items.length > 1 ? (
          <button type="button" disabled={busy} onClick={() => onReview(items.map((d) => d.id), "confirm")} className={outlineButton}>
            <Check className="h-3.5 w-3.5" aria-hidden /> Confirm all {items.length}
          </button>
        ) : null}
      </div>
      <ul>
        {items.map((d) => (
          <li key={d.id} className="flex flex-wrap items-start gap-4 border-t border-gray-200 p-5 dark:border-gray-700">
            <div className="min-w-0 flex-1 basis-64 space-y-2">
              <h4 className="break-words text-section font-semibold text-gray-900 dark:text-gray-100">{d.statement}</h4>
              {d.rationale ? <p className="line-clamp-2 break-words text-[13px] leading-[19px] text-gray-500 dark:text-gray-400">{d.rationale}</p> : null}
              <div className="flex flex-wrap gap-1.5"><StatusPill status={d.status} /><CertaintyPill {...d} /></div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => onOpen(d.id)} aria-label={`Review: ${d.statement}`} className={softButton}>{d.status === "pending" ? "Review" : "View"}</button>
              {d.status === "pending" ? (
                <>
                  <IconButton icon={Check} label={`Confirm: ${d.statement}`} title="Confirm" disabled={busy} onClick={() => onReview([d.id], "confirm")} className="h-8 w-8 rounded-md text-green-700 dark:text-green-300" />
                  <IconButton icon={X} label={`Reject: ${d.statement}`} title="Not a decision: reject" disabled={busy} onClick={() => onReview([d.id], "reject")} className="h-8 w-8 rounded-md text-red-600 dark:text-red-300" />
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  ));
}
