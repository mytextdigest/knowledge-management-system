"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Loader2 } from "lucide-react";
import { SparkleIcon } from "@/components/layout/NavIcons";
import { Pill } from "@/components/repository/DocumentParts";
import { formatDay } from "@/components/repository/documentDisplay";
import { Button } from "@/components/ui/Button";
import { Modal, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { HUMAN_SETTABLE_STATUSES, STATUS_LABELS } from "@/lib/decisionStatus";
import { cn } from "@/lib/utils";
import { CertaintyPill } from "./DecisionReviewQueue";
import { NoteBox, StatusPill } from "./DecisionRow";
import { Field, fieldClass } from "./LogDecisionModal";

// Decision Extraction v2, FR-6: `canReview` (dept_admin who manages this
// decision's department, or super_admin) only toggles whether the controls
// are shown, the API is the actual authority (Decision 5).
const MAX_NOTE_LENGTH = 2000;

const words = (value) => value.replace(/_/g, " ");
const heading = "text-overline uppercase text-(--overline)";

function Evidence({ decision }) {
  if (!decision.certainty) return null;
  const facts = [
    ["Subject", decision.subject],
    ["Involved", decision.actors?.join(", ")],
    ["Alternatives considered", decision.alternatives?.join(", ")],
    ["Signals", decision.signals?.map(words).join(", ")],
  ].filter(([, value]) => value);
  return (
    <section className="space-y-2.5 rounded-lg bg-primary-50 p-4 text-label text-gray-700 dark:bg-primary-900/30 dark:text-gray-200">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-1.5 font-semibold text-primary-600 dark:text-primary-300"><SparkleIcon className="h-3.5 w-3.5" /> Why KMS thinks this is a decision</h3>
        <CertaintyPill {...decision} />
        {typeof decision.score === "number" ? <Pill tone="gray">Score {decision.score}</Pill> : null}
      </div>
      {facts.length ? (
        <dl className="space-y-1">
          {facts.map(([label, value]) => (
            <div key={label}><dt className="inline font-semibold">{label}: </dt><dd className="inline break-words">{value}</dd></div>
          ))}
        </dl>
      ) : null}
      {decision.evidence?.map((e) => (
        <blockquote key={e.id} className="break-words rounded-md bg-white p-2.5 dark:bg-gray-900">
          “{e.quote}” <span className="text-gray-500 dark:text-gray-400">({words(e.type)})</span>
        </blockquote>
      ))}
      {decision.aiStatement && decision.aiStatement !== decision.statement ? <p className="text-gray-500 dark:text-gray-400">Originally extracted as “{decision.aiStatement}”</p> : null}
    </section>
  );
}

const draftOf = (d) => ({
  status: d.status,
  statusNote: d.statusNote || "",
  statement: d.statement || "",
  rationale: d.rationale || "",
  decidedAt: d.decidedAt ? new Date(d.decidedAt).toISOString().slice(0, 10) : "",
});

export default function DecisionDetailModal({ orgId, decisionId, onClose, onChanged }) {
  const url = `/api/org/${encodeURIComponent(orgId)}/decisions/${encodeURIComponent(decisionId)}`;
  const [decision, setDecision] = useState(null);
  const [loadError, setLoadError] = useState("");
  // Edited here and only sent on "Save": an outcome change is a deliberate
  // action, not something that fires on every click.
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    setDecision(null);
    setLoadError("");
    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(res.status === 404 ? "This decision doesn't exist, or you can't open its document." : body.error || "Couldn't load this decision.");
        if (live) { setDecision(body); setDraft(draftOf(body)); }
      })
      .catch((e) => { if (live) setLoadError(e.message); });
    return () => { live = false; };
  }, [url]);

  const set = (key) => (value) => { setSaved(false); setDraft((d) => ({ ...d, [key]: value })); };
  const isPending = decision?.status === "pending";
  const canEditText = decision?.canReview && (isPending || decision.status === "rejected");
  const original = decision && draftOf(decision);
  const isDirty = Boolean(decision) && Object.keys(original).some((key) => original[key] !== draft[key]);

  async function save(status = draft.status) {
    setSaving(true);
    setSaved(false);
    setSaveError("");
    try {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          statusNote: draft.statusNote.trim() || null,
          ...(canEditText ? { statement: draft.statement.trim(), rationale: draft.rationale.trim() || null, decidedAt: draft.decidedAt || null } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Your change wasn't saved. Please try again.");
      setDecision(body);
      setDraft(draftOf(body));
      setSaved(true);
      onChanged?.();
    } catch (e) {
      setSaveError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={onClose} size="lg" className="max-h-[90vh] overflow-y-auto">
      <ModalHeader><ModalTitle className="pr-10">{isPending ? "Review decision" : "Decision"}</ModalTitle></ModalHeader>
      <ModalContent className="space-y-5">
        {loadError ? <p role="alert" className="text-sm text-red-600 dark:text-red-300">{loadError}</p> : !decision ? (
          <p role="status" className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…</p>
        ) : (
          <>
            {canEditText ? (
              <div className="space-y-4">
                <Field label="Statement"><textarea rows={2} maxLength={2000} value={draft.statement} onChange={(e) => set("statement")(e.target.value)} disabled={saving} className={fieldClass} /></Field>
                <Field label="Rationale"><textarea rows={3} maxLength={4000} value={draft.rationale} onChange={(e) => set("rationale")(e.target.value)} disabled={saving} placeholder="Optional" className={fieldClass} /></Field>
                <Field label="Decided on"><input type="date" value={draft.decidedAt} onChange={(e) => set("decidedAt")(e.target.value)} disabled={saving} className={cn(fieldClass, "w-auto")} /></Field>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words text-section font-semibold text-gray-900 dark:text-gray-100">{decision.statement}</p>
                  <StatusPill status={decision.status} />
                </div>
                <p className="whitespace-pre-line break-words text-sm text-gray-600 dark:text-gray-300">{decision.rationale || "No rationale was recorded."}</p>
                {decision.decidedAt ? <p className="text-xs text-gray-500 dark:text-gray-400">Decided {formatDay(decision.decidedAt)}</p> : null}
              </div>
            )}

            <Evidence decision={decision} />

            <Link href={`/document?id=${encodeURIComponent(decision.document.id)}`} className="flex items-center gap-2.5 rounded-lg border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-gray-700 dark:text-gray-100 dark:hover:bg-gray-800">
              <FileText className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{decision.document.filename || "Source document"}</span>
              <span className="max-w-40 shrink-0 truncate text-xs text-gray-500 dark:text-gray-400">{decision.document.projectName || decision.document.departmentName}</span>
            </Link>

            {decision.lessons.map((lesson) => (
              <NoteBox key={lesson.id} title={`Lesson learned${lesson.topic ? `: ${lesson.topic}` : ""}${lesson.status === "published" ? "" : " · draft, not published yet"}`}>
                {lesson.whatHappened}
                {lesson.whatWorked ? <p className="mt-1"><b className="font-semibold">What worked:</b> {lesson.whatWorked}</p> : null}
                {lesson.whatDidntWork ? <p className="mt-1"><b className="font-semibold">What didn&apos;t:</b> {lesson.whatDidntWork}</p> : null}
                {lesson.recommendation ? <p className="mt-1"><b className="font-semibold">Next time:</b> {lesson.recommendation}</p> : null}
              </NoteBox>
            ))}

            {decision.timelineEvents.length ? (
              <section className="space-y-1.5">
                <h3 className={heading}>On the timeline</h3>
                {decision.timelineEvents.map((event) => (
                  <p key={event.id} className="flex items-baseline justify-between gap-3 text-label text-gray-600 dark:text-gray-300">
                    <span className="min-w-0 truncate">{event.description}</span>
                    <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{formatDay(event.occurredAt)}</span>
                  </p>
                ))}
              </section>
            ) : null}

            {decision.canReview ? (
              <section className="space-y-3 border-t border-gray-200 pt-5 dark:border-gray-700">
                {isPending ? null : (
                  <div role="group" aria-label="Outcome" className="flex flex-wrap items-center gap-1.5">
                    <span className={cn(heading, "mr-1")} aria-hidden>Outcome</span>
                    {HUMAN_SETTABLE_STATUSES.map((s) => (
                      <button key={s} type="button" aria-pressed={draft.status === s} disabled={saving} onClick={() => set("status")(s)} className={cn("rounded-full px-[11px] py-[5px] text-label focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", draft.status === s ? "bg-primary-600 font-semibold text-white" : "bg-gray-100 font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600")}>
                        {STATUS_LABELS[s]}
                      </button>
                    ))}
                  </div>
                )}
                <Field label={isPending ? "Note (optional)" : "Why this outcome? (optional, shown wherever the decision is cited, including chat)"}>
                  <textarea rows={2} maxLength={MAX_NOTE_LENGTH} value={draft.statusNote} onChange={(e) => set("statusNote")(e.target.value)} disabled={saving} className={fieldClass} />
                </Field>
                {saveError ? <p role="alert" className="text-label text-red-600 dark:text-red-300">{saveError}</p> : null}
                <div className="flex items-center justify-end gap-2">
                  {saved && !isDirty ? <span role="status" className="mr-auto text-label text-green-700 dark:text-green-300">Saved</span> : null}
                  {isPending ? (
                    <>
                      <Button type="button" variant="outline" disabled={saving} onClick={() => save("rejected")}>Reject</Button>
                      <Button type="button" disabled={saving || !draft.statement.trim()} onClick={() => save("active")}>{saving ? "Saving…" : "Confirm"}</Button>
                    </>
                  ) : (
                    <Button type="button" disabled={saving || !isDirty || !draft.statement.trim()} onClick={() => save()}>{saving ? "Saving…" : "Save"}</Button>
                  )}
                </div>
              </section>
            ) : decision.statusNote ? <NoteBox title="About this outcome">{decision.statusNote}</NoteBox> : null}

            {decision.reviewedBy ? (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Reviewed by {decision.reviewedBy.name || decision.reviewedBy.email}{decision.reviewedAt ? ` on ${formatDay(decision.reviewedAt)}` : ""}
              </p>
            ) : null}
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
