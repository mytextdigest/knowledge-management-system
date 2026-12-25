"use client";

import OutcomeForm, { postJson } from "./OutcomeForm";

const OPTIONS = [
  ["valid", "Still valid", "Nothing changes. The next review is scheduled."],
  ["update", "Needs update", "The document goes back to draft and its owner is told why."],
  ["retire", "Recommend retiring", "The owner is told why and asked to start the approval to retire it."],
];
export const REVIEW_SAVED = {
  valid: "Thanks, the document is confirmed as still valid.",
  update: "Update requested: the document is back in draft.",
  retire: "Retirement recommended.",
};

/** The outcome of one periodic review. A coming review (no id yet) is started first. */
export default function ReviewOutcomeForm({ orgId, review, onDone, onCancel }) {
  async function save(outcome, note) {
    const api = `/api/org/${encodeURIComponent(orgId)}/reviews`;
    const id = review.id || (await postJson(api, { documentId: review.documentId })).id;
    await postJson(`${api}/${encodeURIComponent(id)}/outcome`, { outcome, note: note || undefined });
    onDone?.(outcome);
  }
  return <OutcomeForm legend="Is this document still accurate and current?" options={OPTIONS} submitLabel="Save review" onSave={save} onCancel={onCancel} />;
}
