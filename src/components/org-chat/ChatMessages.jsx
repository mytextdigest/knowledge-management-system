"use client";

import { AlertTriangle, Bot, Copy, FileQuestion, FileText, Lightbulb, Loader2, Scale, Users } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AnswerFeedback, ConfidenceChip, LowConfidenceBanner, WhyThisAnswer } from "@/components/chat/AnswerTrust";
import { disagreements, sourceParts } from "@/lib/orgChat.mjs";
import { cn } from "@/lib/utils";
import { SourceNumber } from "./SourceDialogs";

const heading = ({ children }) => <h3 className="mt-4 font-semibold first:mt-0">{children}</h3>;
const markdown = {
  h1: heading, h2: heading, h3: heading, h4: heading,
  p: ({ children }) => <p className="mt-2 first:mt-0">{children}</p>,
  ul: ({ children }) => <ul className="mt-2 list-disc space-y-1 pl-5 first:mt-0">{children}</ul>,
  ol: ({ children, start }) => <ol start={start} className="mt-2 list-decimal space-y-1 pl-5 first:mt-0">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-600 underline dark:text-primary-300">{children}</a>,
  pre: ({ children }) => <pre className="mt-2 overflow-x-auto rounded-md bg-gray-100 p-3 text-label first:mt-0 dark:bg-gray-900 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
  code: ({ children }) => <code className="rounded bg-gray-100 px-1 py-0.5 text-label dark:bg-gray-900">{children}</code>,
  table: ({ children }) => <div className="mt-2 overflow-x-auto first:mt-0"><table className="w-full text-left text-sm">{children}</table></div>,
  th: ({ children }) => <th className="border-b border-gray-200 px-2.5 py-1.5 font-semibold dark:border-gray-700">{children}</th>,
  td: ({ children }) => <td className="border-b border-gray-200 px-2.5 py-1.5 align-top dark:border-gray-700">{children}</td>,
};

export function Question({ message, initial }) {
  return (
    <div className="flex items-start justify-end gap-3">
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-xl rounded-br-[4px] bg-primary-600 px-4 py-3 text-nav font-medium text-white sm:max-w-[70%]">
        <span className="sr-only">You asked: </span>{message.content}
      </p>
      <span aria-hidden className="mt-1.5 hidden h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-primary-50 text-label font-semibold text-primary-600 sm:flex dark:bg-primary-900/40 dark:text-primary-300">{initial}</span>
    </div>
  );
}

function SourceChip({ number, source, onOpen }) {
  const shell = "inline-flex max-w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-label sm:max-w-[340px]";
  if (source.unavailable)
    return (
      <span className={cn(shell, "border-dashed border-gray-300 text-gray-500 dark:border-gray-600 dark:text-gray-400")}>
        <SourceNumber>{number}</SourceNumber><FileQuestion className="h-3.5 w-3.5 shrink-0" aria-hidden /> No longer available
      </span>
    );
  const { name, detail } = sourceParts(source);
  const Icon = source.type === "decision" ? Scale : source.type === "lesson" ? Lightbulb : FileText;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={[name, detail].filter(Boolean).join(" · ")}
      className={cn(shell, "border-gray-200 bg-white hover:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-gray-700 dark:bg-gray-800 dark:hover:border-primary-400")}
    >
      <SourceNumber>{number}</SourceNumber>
      <Icon className={cn("h-3.5 w-3.5 shrink-0", source.type === "decision" ? "text-violet-600 dark:text-violet-300" : source.type === "lesson" ? "text-amber-700 dark:text-amber-300" : "text-gray-500 dark:text-gray-400")} aria-hidden />
      <span className="truncate font-medium text-gray-900 dark:text-gray-100">{name}</span>
      {detail ? <span className="max-w-[45%] shrink-0 truncate text-gray-500 dark:text-gray-400">· {detail}</span> : null}
      {source.mayBeOutdated ? <span className="shrink-0 rounded-full bg-amber-50 px-1.5 text-pill font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-200">Outdated?</span> : null}
    </button>
  );
}

function Disagreement({ conflict, onCompare }) {
  const [a, b] = conflict.pair;
  return (
    <div className="mt-3.5 rounded-lg bg-amber-50 p-3.5 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
      <p className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden />
        <span className="min-w-0 break-words">
          <strong className="font-semibold">Sources disagree.</strong>{" "}
          {conflict.summary || `${sourceParts(a.source).name} and ${sourceParts(b.source).name} say different things.`} (Sources {a.number} and {b.number})
        </span>
      </p>
      <button type="button" onClick={onCompare} className="ml-6 mt-2.5 inline-flex h-8 items-center rounded-md border border-amber-200 bg-white px-3 text-label font-semibold text-amber-700 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-amber-800 dark:bg-gray-900 dark:text-amber-200 dark:hover:bg-gray-800">
        Compare sources
      </button>
    </div>
  );
}

const rowLabel = "text-overline uppercase text-(--overline)";

/** `experts`: people who know the topic, given for the newest answer only. */
export function Answer({ message: m, orgId, experts = [], onAsk, onCopy, onFeedback, onReportGap, onOpenSource, onCompare }) {
  const finished = !m.streaming;
  const low = finished && m.confidence === "low" && m.explanation?.method;
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="mt-1 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600 sm:flex dark:bg-violet-900/40 dark:text-violet-300"><Bot className="h-4 w-4" /></span>
      <div className="min-w-0 max-w-[780px] flex-1 space-y-3.5">
        <div className="rounded-xl rounded-tl-[4px] border border-gray-200 bg-white p-[18px] text-nav text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
          <span className="sr-only">Answer: </span>
          {m.content ? (
            <div id={`text-${m.key}`} className="break-words"><ReactMarkdown remarkPlugins={[remarkGfm]} components={markdown}>{m.content}</ReactMarkdown></div>
          ) : m.streaming ? (
            <span className="flex items-center gap-2 text-gray-500 dark:text-gray-400"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Looking through the documents you can access…</span>
          ) : (
            <span className="text-gray-500 dark:text-gray-400">This answer came back empty. Try asking again.</span>
          )}
          {finished ? disagreements(m).map((c, i) => <Disagreement key={i} conflict={c} onCompare={() => onCompare(c)} />) : null}
        </div>

        {finished ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
            <ConfidenceChip band={m.confidence} score={m.confidenceScore} />
            <WhyThisAnswer explanation={m.explanation} />
            <div className="ml-auto flex items-center gap-0.5">
              <button type="button" onClick={onCopy} aria-label="Copy answer" title="Copy answer" className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-100"><Copy className="h-[15px] w-[15px]" aria-hidden /></button>
            </div>
            <AnswerFeedback feedback={m.feedback} reason={m.feedbackReason} onFeedback={onFeedback} />
          </div>
        ) : null}

        {low ? (
          <LowConfidenceBanner orgId={orgId} explanation={m.explanation} suggestions={m.suggestions} experts={experts} onAsk={onAsk} onReportGap={onReportGap} gapState={m.gapState} />
        ) : null}

        {m.sources.length ? (
          <div className="space-y-2">
            <h3 className={rowLabel}>Sources</h3>
            <div className="flex flex-wrap gap-2">
              {m.sources.map((s, i) => <SourceChip key={i} number={i + 1} source={s} onOpen={() => onOpenSource(s)} />)}
            </div>
          </div>
        ) : null}

        {finished && !low && experts.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={cn(rowLabel, "inline-flex items-center gap-1.5")}><Users className="h-3.5 w-3.5" aria-hidden /> People to ask</h3>
            {experts.map((e) => (
              <a key={e.id} href={`mailto:${e.email}`} title={`Email ${e.email}`} className="inline-flex max-w-full items-center rounded-full bg-primary-50 px-3 py-1.5 text-label font-medium text-primary-600 hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-primary-900/40 dark:text-primary-300">
                <span className="truncate">{e.name || e.email}{e.topic ? ` · ${e.topic}` : ""}</span>
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
