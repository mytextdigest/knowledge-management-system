"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { FileBadge } from "@/components/repository/DocumentParts";
import { documentTitle, formatDay } from "@/components/repository/documentDisplay";
import { Modal, ModalContent, ModalDescription, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { approvalEffect, dueIn } from "@/lib/taskList.mjs";
import OutcomeForm, { postJson } from "./OutcomeForm";
import ReviewOutcomeForm, { REVIEW_SAVED } from "./ReviewOutcomeForm";

const person = (p) => p?.name || p?.email || "a former member";

function approvalOptions({ kind }) {
  const back = kind === "decommission" ? "The document stays as it is and the submitter is told why." : "The document goes back to draft and the submitter is told why.";
  return [["approve", "Approve", null], ["request_changes", "Request changes", back], ["reject", "Reject", back]];
}

/** Decide an approval, or do a periodic review. `onDone(message)` once it is saved. */
export default function TaskDialog({ orgId, tab, task, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const { document } = task;
  const review = tab === "reviews";

  async function decide(action, comment) {
    setBusy(true);
    try {
      const result = await postJson(`/api/org/${encodeURIComponent(orgId)}/workflow-tasks/${encodeURIComponent(task.id)}/decision`, { action, comment: comment || undefined });
      onDone(
        action === "request_changes" ? "Changes requested."
          : action === "reject" ? "Rejected."
          : result.published ? "Approved and published."
          : result.waitingForOthers ? "Approved. Waiting for the other approvers."
          : result.status === "in_review" ? "Approved. It's now with the next stage."
          : "Approved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen onClose={busy ? () => {} : onClose} closeOnOverlayClick={false} className="max-h-[90vh] overflow-y-auto">
      <ModalHeader>
        <ModalTitle className="pr-10">{review ? "Periodic review" : "Review for approval"}</ModalTitle>
        <ModalDescription>
          {review
            ? `${task.policy?.name || "Periodic review"} · due ${formatDay(task.dueAt)}, ${dueIn(task.dueAt).label.toLowerCase()}`
            : `${task.instance.definition.name} · stage ${task.stage.position} of ${task.instance.definition._count.stages}: ${task.stage.name}`}
        </ModalDescription>
      </ModalHeader>
      <ModalContent className="space-y-4">
        <a
          href={`/document?id=${encodeURIComponent(document.id)}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 rounded-lg border border-gray-200 px-3.5 py-3 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-gray-700 dark:hover:bg-gray-800"
        >
          <FileBadge document={document} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold text-gray-900 dark:text-gray-100">{documentTitle(document)}</span>
            <span className="block text-label text-gray-500 dark:text-gray-400">
              {review ? "Read it before you decide" : `Submitted by ${person(task.instance.submittedBy)} on ${formatDay(task.instance.createdAt)}`}
            </span>
          </span>
          <ExternalLink className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          <span className="sr-only">Opens in a new tab</span>
        </a>
        {review && document.lifecycleSuggestion === "archived" ? (
          <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
            May be outdated{document.lifecycleSuggestionReason ? `: ${document.lifecycleSuggestionReason}` : ""}
          </p>
        ) : null}
        {review ? (
          <ReviewOutcomeForm orgId={orgId} review={task} onDone={(outcome) => onDone(REVIEW_SAVED[outcome])} onCancel={onClose} />
        ) : (
          <OutcomeForm
            legend="Your decision"
            options={approvalOptions(task.instance.definition).map(([value, label, hint]) => [value, label, hint || approvalEffect(task)])}
            reasonLabel="Comment"
            submitLabel="Submit decision"
            onSave={decide}
            onCancel={onClose}
          />
        )}
      </ModalContent>
    </Modal>
  );
}
