"use client";

import { ExternalLink, FileText, Lightbulb, Scale } from "lucide-react";
import { outlineButton, softButton } from "@/components/decisions/DecisionRow";
import OpenInSourceLink from "@/components/documents/OpenInSourceLink";
import { Pill } from "@/components/repository/DocumentParts";
import { formatDay } from "@/components/repository/documentDisplay";
import { Modal, ModalContent, ModalDescription, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { sourceParts } from "@/lib/orgChat.mjs";
import { cn } from "@/lib/utils";

const box = "whitespace-pre-line rounded-lg bg-gray-50 p-4 text-sm leading-[22px] text-gray-800 dark:bg-gray-800 dark:text-gray-100";
const noText = "No preview is available for this source.";

/** Opens the document where it was cited. KMS checks access again there. */
function OpenDocument({ source, className }) {
  if (!source.documentId) return null;
  const label = !source.viewerUrl || !source.locator
    ? "Open document"
    : source.times?.length
      ? `Play from ${source.locator.split(",")[0]}`
      : `Open at slide ${source.slides?.[0]}`;
  return (
    <a href={source.viewerUrl || `/document?id=${encodeURIComponent(source.documentId)}`} target="_blank" rel="noopener noreferrer" className={cn(softButton, className)}>
      <ExternalLink className="h-3.5 w-3.5" aria-hidden /> {label}
    </a>
  );
}

function Part({ label, children }) {
  if (!children) return null;
  return (
    <div>
      <h3 className="mb-1.5 text-overline uppercase text-(--overline)">{label}</h3>
      <p className={box}>{children}</p>
    </div>
  );
}

function SourceBody({ source }) {
  if (source.type === "decision")
    return <><Part label="Decision">{source.statement}</Part><Part label="Rationale">{source.rationale}</Part></>;
  if (source.type === "lesson")
    return (
      <>
        <Part label="What happened">{source.whatHappened}</Part>
        <Part label="What worked">{source.whatWorked}</Part>
        <Part label="What didn’t work">{source.whatDidntWork}</Part>
        <Part label="Recommendation">{source.recommendation}</Part>
      </>
    );
  return <Part label="What the answer read">{source.preview || noText}</Part>;
}

const KINDS = { decision: ["Decision", Scale], lesson: ["Lesson learned", Lightbulb] };

export function SourceDialog({ source, onClose }) {
  const [kind, Icon] = KINDS[source?.type] || ["Source", FileText];
  const facts = source
    ? [
        ["Cited from", source.times?.length ? `${source.locator} (time in the recording)` : source.locator],
        ["Transcript of", source.recording?.filename],
        ["Kind", source.label],
        ["Department", source.department],
        ["Project", source.project],
      ].filter(([, value]) => value)
    : [];
  return (
    <Modal isOpen={Boolean(source)} onClose={onClose} size="lg">
      {source ? (
        <>
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2 pr-10"><Icon className="h-[18px] w-[18px] shrink-0 text-primary-600 dark:text-primary-300" aria-hidden /> {kind}</ModalTitle>
            <ModalDescription className="break-words">{source.type === "lesson" ? source.topic || "Untitled lesson" : source.filename || "Source document"}</ModalDescription>
          </ModalHeader>
          <ModalContent className="max-h-[70vh] space-y-4 overflow-y-auto">
            {source.mayBeOutdated ? <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700 dark:bg-amber-900/30 dark:text-amber-200">May be outdated: this document has been flagged for review.</p> : null}
            <SourceBody source={source} />
            {facts.length ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                {facts.map(([label, value]) => (
                  <div key={label} className="contents"><dt className="text-gray-500 dark:text-gray-400">{label}</dt><dd className="min-w-0 break-words text-gray-900 dark:text-gray-100">{value}</dd></div>
                ))}
              </dl>
            ) : null}
            {source.documentId ? (
              <div className="flex flex-wrap items-center gap-2">
                <OpenDocument source={source} />
                <OpenInSourceLink url={source.externalUrl} sourceProvider={source.sourceProvider} className={outlineButton} />
              </div>
            ) : null}
          </ModalContent>
        </>
      ) : null}
    </Modal>
  );
}

/** The two sources of a disagreement, side by side. */
export function CompareDialog({ conflict, onClose }) {
  return (
    <Modal isOpen={Boolean(conflict)} onClose={onClose} size="xl">
      {conflict ? (
        <>
          <ModalHeader>
            <ModalTitle className="pr-10">Compare sources</ModalTitle>
            {conflict.summary ? <ModalDescription>{conflict.summary}</ModalDescription> : null}
          </ModalHeader>
          <ModalContent className="grid max-h-[70vh] gap-4 overflow-y-auto md:grid-cols-2">
            {conflict.pair.map(({ number, source, info }) => (
              <section key={number} className="flex min-w-0 flex-col gap-3 rounded-lg border border-gray-200 p-4 dark:border-gray-700">
                <div className="flex items-start gap-2.5">
                  <SourceNumber>{number}</SourceNumber>
                  <h3 className="min-w-0 break-words text-sm font-semibold text-gray-900 dark:text-gray-100">{sourceParts(source).name}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                  {info?.lastUpdated ? <span>Updated {formatDay(info.lastUpdated)}</span> : null}
                  {source.locator ? <span>{source.locator}</span> : null}
                  {info?.flags?.includes("superseded") ? <Pill tone="amber">Replaced by a newer document</Pill> : null}
                  {source.mayBeOutdated ? <Pill tone="amber">May be outdated</Pill> : null}
                </div>
                <p className={cn(box, "flex-1")}>{source.preview || noText}</p>
                <OpenDocument source={source} className="self-start" />
              </section>
            ))}
          </ModalContent>
        </>
      ) : null}
    </Modal>
  );
}

export function SourceNumber({ children }) {
  return <span className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded bg-primary-50 px-1 text-[11px] font-semibold text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">{children}</span>;
}
