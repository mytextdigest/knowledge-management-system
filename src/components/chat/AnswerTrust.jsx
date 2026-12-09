'use client';

// EKP E10 (F1-M1): what a chat answer shows about how far to trust it:
// a confidence chip with the score, the "Why this answer" panel, a banner with
// next steps for a Low answer, and Helpful / Not helpful with a reason.
import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle, ChevronDown, ChevronRight, FileQuestion, HelpCircle, Info, Loader2, MessageCircleQuestion, ThumbsDown, ThumbsUp, Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEFAULT_CONFIDENCE_SETTINGS, FEEDBACK_REASONS } from '@/lib/answers/confidence.mjs';

const BAND_STYLES = {
  high: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  medium: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  low: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
};
const BAND_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };
const BAR = { high: 'bg-green-500', medium: 'bg-amber-500', low: 'bg-red-500' };

const SOURCE_SYSTEMS = { sharepoint: 'SharePoint', servicenow: 'ServiceNow', manual: 'Uploaded', upload: 'Uploaded' };
const MATCHED_BY = { semantic: 'Meaning', keyword: 'Keyword', term: 'Taxonomy term', graph: 'Related document' };
const SIGNAL_LABEL = {
  match: 'Match strength',
  agreement: 'Sources that agree',
  freshness: 'Up-to-date sources',
  noConflict: 'No conflicts',
};

const pct = (x) => `${Math.round(Number(x || 0) * 100)}%`;
const bandOfMatch = (m) => (m >= 0.75 ? 'high' : m >= 0.5 ? 'medium' : 'low');

/** "High · 82%" (FQ-1 default: band and number on every answer). Old answers show the band only. */
export function ConfidenceChip({ band, score }) {
  if (!band) return null;
  return (
    <span className={cn('inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11px] font-medium', BAND_STYLES[band] || BAND_STYLES.low)}>
      {score === null || score === undefined ? `${BAND_LABEL[band] || band} confidence` : `Confidence ${BAND_LABEL[band] || band} · ${score}%`}
    </span>
  );
}

function HowCalculated({ weights, bands }) {
  const [open, setOpen] = useState(false);
  const raw = weights || DEFAULT_CONFIDENCE_SETTINGS.weights;
  const total = Object.values(raw).reduce((a, x) => a + Number(x || 0), 0) || 1;
  const w = Object.fromEntries(Object.entries(raw).map(([k, x]) => [k, Number(x || 0) / total])); // share of the score
  const b = bands || DEFAULT_CONFIDENCE_SETTINGS.bands;
  return (
    <span className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 text-[11px] text-gray-500 underline-offset-2 hover:text-blue-600 hover:underline dark:text-gray-400"
        aria-expanded={open}
      >
        <HelpCircle className="h-3 w-3" /> How is this calculated?
      </button>
      {open && (
        <div role="dialog" className="absolute left-0 z-20 mt-1 w-80 rounded-lg border border-gray-200 bg-white p-3 text-xs text-gray-700 shadow-lg dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
          <p className="mb-1 font-semibold">How confidence is calculated</p>
          <p className="mb-2">
            The score (0–100) combines four signals from the documents found for your question. No AI judges its own answer.
          </p>
          <ul className="mb-2 list-disc space-y-0.5 pl-4">
            <li><strong>Match strength</strong> ({pct(w.match)}): how closely the best passage matches the question, by meaning or by containing most of its key words.</li>
            <li><strong>Sources that agree</strong> ({pct(w.agreement)}): one document 30%, two 70%, three or more 100%.</li>
            <li><strong>Up-to-date sources</strong> ({pct(w.freshness)}): share of sources not flagged as possibly outdated or replaced.</li>
            <li><strong>No conflicts</strong> ({pct(w.noConflict)}): no two sources are flagged as disagreeing.</li>
          </ul>
          <p>High is {b.high} or more, Medium {b.medium}–{b.high - 1}, Low below {b.medium}. Weights and bands are set by admins in Org Settings (answers.confidence).</p>
          <button type="button" onClick={() => setOpen(false)} className="mt-2 text-blue-600 hover:underline dark:text-blue-400">Close</button>
        </div>
      )}
    </span>
  );
}

function SourceRow({ source }) {
  if (source.unavailable) {
    return (
      <li className="flex items-center gap-2 rounded-md border border-dashed border-gray-300 px-3 py-2 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
        <FileQuestion className="h-3.5 w-3.5 flex-shrink-0" />
        <span>This source is no longer available.</span>
        <span className="ml-auto">{pct(source.match)} match</span>
      </li>
    );
  }
  const band = bandOfMatch(source.match);
  return (
    <li className="rounded-md border border-gray-200 px-3 py-2 text-xs dark:border-gray-700">
      <div className="flex flex-wrap items-center gap-2">
        <a href={source.link || `/document?id=${encodeURIComponent(source.documentId)}`} target="_blank" rel="noopener noreferrer" className="min-w-0 max-w-full truncate font-medium text-blue-700 hover:underline dark:text-blue-300">
          {source.title}
        </a>
        {source.location && <span className="text-gray-500 dark:text-gray-400">· {source.location}</span>}
        <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          {SOURCE_SYSTEMS[source.sourceSystem] || source.sourceSystem}
        </span>
        {(source.flags || []).includes('may_be_outdated') && (
          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">May be outdated</span>
        )}
        {(source.flags || []).includes('superseded') && (
          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Replaced by a newer document</span>
        )}
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700" aria-hidden="true">
          <div className={cn('h-full rounded-full', BAR[band])} style={{ width: pct(source.match) }} />
        </div>
        <span className="text-gray-600 dark:text-gray-300">{pct(source.match)} match</span>
        {source.matchedBy?.length > 0 && (
          <span className="text-gray-500 dark:text-gray-400">by {source.matchedBy.map((m) => MATCHED_BY[m] || m).join(', ').toLowerCase()}</span>
        )}
        {source.lastUpdated && <span className="ml-auto text-gray-500 dark:text-gray-400">Updated {source.lastUpdated}</span>}
      </div>
    </li>
  );
}

/** The collapsible "Why this answer" panel. Shown only for answers saved with an explanation. */
export function WhyThisAnswer({ explanation }) {
  const [open, setOpen] = useState(false);
  if (!explanation?.method) return null;
  const sources = explanation.sources || [];
  const byId = new Map(sources.filter((s) => s.documentId).map((s) => [s.documentId, s.title]));
  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-blue-600 dark:text-gray-300 dark:hover:text-blue-400"
      >
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        Why this answer
      </button>
      {open && (
        <div className="mt-2 space-y-3 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900">
          {explanation.score === null || explanation.score === undefined ? (
            <p className="text-xs text-gray-600 dark:text-gray-300">No documents you can access matched this question, so there is no confidence score.</p>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
              {Object.entries(SIGNAL_LABEL).map(([k, label]) => (
                <div key={k}>
                  <span className="block text-gray-500 dark:text-gray-400">{label}</span>
                  <strong className="text-gray-900 dark:text-gray-100">{pct(explanation.signals?.[k])}</strong>
                </div>
              ))}
            </div>
          )}
          {sources.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">Sources used</p>
              <ul className="space-y-1.5">
                {sources.map((s, i) => <SourceRow key={s.documentId || `gone-${i}`} source={s} />)}
              </ul>
            </div>
          )}
          {(explanation.conflicts || []).map((c, i) => (
            <p key={i} className="flex items-start gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>
                These sources disagree:{' '}
                {c.documentIds.map((id, j) => (
                  <span key={id}>
                    {j > 0 && ' and '}
                    <a href={`/document?id=${encodeURIComponent(id)}`} target="_blank" rel="noopener noreferrer" className="font-medium underline">{byId.get(id) || 'a source'}</a>
                  </span>
                ))}
                {c.summary ? `. ${c.summary}` : ''}
              </span>
            </p>
          ))}
          <HowCalculated weights={explanation.weights} bands={explanation.bands} />
        </div>
      )}
    </div>
  );
}

/** E10.3: amber banner with next steps when the answer is Low. */
export function LowConfidenceBanner({ orgId, explanation, suggestions, experts, onAsk, onReportGap, gapState }) {
  const noSources = explanation?.score === null || explanation?.score === undefined;
  const list = suggestions?.length ? suggestions : explanation?.suggestions || [];
  const reported = gapState === 'done' || Boolean(explanation?.gapReportedAt);
  return (
    <div role="status" className="w-full rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-100">
      <p className="flex items-center gap-1.5 font-semibold">
        <AlertTriangle className="h-3.5 w-3.5" />
        {noSources ? 'Low confidence: no documents you can access matched your question.' : 'Low confidence: the documents found only partly match your question.'}
      </p>
      <div className="mt-2 space-y-2">
        {list.length > 0 && (
          <div>
            <p className="mb-1 flex items-center gap-1 font-medium"><MessageCircleQuestion className="h-3.5 w-3.5" /> Try a narrower question</p>
            <div className="flex flex-wrap gap-1.5">
              {list.map((q) => (
                <button key={q} type="button" onClick={() => onAsk(q)} className="rounded-full border border-amber-300 bg-white px-2.5 py-1 text-left text-amber-900 hover:border-amber-500 dark:border-amber-700 dark:bg-gray-900 dark:text-amber-100">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        <div>
          <p className="mb-1 flex items-center gap-1 font-medium"><Users className="h-3.5 w-3.5" /> Ask an expert</p>
          {experts?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {experts.slice(0, 3).map((e) => (
                <span key={`${e.id}-${e.topic}`} className="rounded-md border border-amber-200 bg-white px-2 py-1 dark:border-amber-800 dark:bg-gray-900">
                  <strong>{e.name || e.email}</strong>{e.topic ? ` · ${e.topic}` : ''}{e.name && e.email ? ` · ${e.email}` : ''}
                </span>
              ))}
            </div>
          ) : (
            <Link href={`/org/${orgId}/experts`} className="underline">Find people who know this topic</Link>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={reported || gapState === 'busy'}
            onClick={onReportGap}
            className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {gapState === 'busy' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Info className="h-3 w-3" />}
            {reported ? 'Knowledge gap reported' : 'Report a knowledge gap'}
          </button>
          {reported && <span>Your question is in the knowledge gap list for admins.</span>}
          {gapState === 'error' && <span>Couldn&rsquo;t report it. Please try again.</span>}
        </div>
      </div>
    </div>
  );
}

/** E10.4: Helpful / Not helpful, with an optional reason for Not helpful. */
export function AnswerFeedback({ feedback, reason, onFeedback }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-1" aria-label="Rate this answer">
      <button
        type="button"
        onClick={() => { setAsking(false); onFeedback(feedback === 'up' ? null : 'up'); }}
        className={cn('rounded-md p-1.5 transition', feedback === 'up'
          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
          : 'text-gray-400 hover:bg-gray-100 hover:text-green-600 dark:hover:bg-gray-800')}
        title="Helpful"
        aria-pressed={feedback === 'up'}
      >
        <ThumbsUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => {
          if (feedback === 'down') { setAsking(false); onFeedback(null); return; }
          setAsking(true);
          onFeedback('down');
        }}
        className={cn('rounded-md p-1.5 transition', feedback === 'down'
          ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
          : 'text-gray-400 hover:bg-gray-100 hover:text-red-600 dark:hover:bg-gray-800')}
        title="Not helpful"
        aria-pressed={feedback === 'down'}
      >
        <ThumbsDown className="h-3.5 w-3.5" />
      </button>
      {feedback === 'down' && reason && !asking && (
        <button type="button" onClick={() => setAsking(true)} className="text-[11px] text-gray-500 hover:underline dark:text-gray-400">
          {FEEDBACK_REASONS[reason]}
        </button>
      )}
      {feedback === 'down' && asking && (
        <span className="flex flex-wrap items-center gap-1 text-[11px]">
          <span className="text-gray-500 dark:text-gray-400">What was wrong? (optional)</span>
          {Object.entries(FEEDBACK_REASONS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => { setAsking(false); onFeedback('down', reason === key ? null : key); }}
              aria-pressed={reason === key}
              className={cn('rounded-full border px-2 py-0.5', reason === key
                ? 'border-red-400 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-900/30 dark:text-red-300'
                : 'border-gray-300 text-gray-600 hover:border-red-300 dark:border-gray-700 dark:text-gray-300')}
            >
              {label}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}
