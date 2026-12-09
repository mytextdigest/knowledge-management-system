'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ChevronDown, ChevronRight, Download, Loader2, X } from 'lucide-react';
import Layout from '@/components/layout/Layout';
import AnalyticsTabs from '@/components/analytics/AnalyticsTabs';
import { FEEDBACK_REASONS } from '@/lib/answers/confidence.mjs';

// Same styles as the Content health tab.
const control = 'rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';
const card = 'rounded-lg border border-gray-200 p-4 dark:border-gray-700';
const eyebrow = 'block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';
const linkBtn = 'inline-flex items-center gap-2 rounded-md border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800';

const LABELS = {
  total: 'Searches',
  noResults: 'No-result searches',
  ctr1: 'CTR@1',
  ctr3: 'CTR@3',
  ctr10: 'CTR@10',
  reformulationRate: 'Reformulation rate',
  averageDwellSeconds: 'Mean dwell',
  dwellSamples: 'Dwell samples',
  lowConfidenceRate: 'Low-confidence answers',
  knownConfidenceAnswers: 'Answers with confidence',
};
const PERCENT = new Set(['ctr1', 'ctr3', 'ctr10', 'reformulationRate', 'lowConfidenceRate']);
const SOURCES = [['', 'All sources'], ['manual', 'Manual'], ['sharepoint', 'SharePoint'], ['servicenow', 'ServiceNow']];

function format(key, value) {
  if (value == null) return '—';
  if (PERCENT.has(key)) return `${Number(value).toFixed(1)}%`;
  if (key === 'averageDwellSeconds') return `${Number(value).toFixed(1)} s`;
  return String(Math.round(Number(value)));
}

function Gap({ gap }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-t border-gray-200 first:border-t-0 dark:border-gray-700">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex w-full items-center gap-2 p-3 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800">
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="flex-1 font-medium">{gap.topic}</span>
        <span className="rounded-full bg-gray-100 px-2 text-xs text-gray-600 dark:bg-gray-700 dark:text-gray-300">{gap.matchingQueries} {gap.matchingQueries === 1 ? 'query' : 'queries'}</span>
      </button>
      {open && (
        <ul className="space-y-1 px-9 pb-3 text-xs text-gray-700 dark:text-gray-300">
          {gap.queries.map(x => <li key={x.id} className="flex justify-between gap-3"><span>{x.normalizedQuery}</span><span className="text-gray-500 dark:text-gray-400">{new Date(x.createdAt).toLocaleString()}</span></li>)}
        </ul>
      )}
    </li>
  );
}

function QueryTable({ rows, empty }) {
  if (!rows.length) return <p className="rounded-md border border-gray-200 p-6 text-sm text-gray-500 dark:border-gray-700">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-md border border-gray-200 dark:border-gray-700">
      <table className="w-full text-left text-sm">
        <thead className="bg-gray-50 text-xs uppercase text-gray-600 dark:bg-gray-900 dark:text-gray-300"><tr><th className="p-3">Query</th><th className="p-3 text-right">Count</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.query} className="border-t border-gray-200 dark:border-gray-700"><td className="p-3">{r.query}</td><td className="p-3 text-right">{r.count}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export default function SearchQuality() {
  const { orgId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [departmentId, setDepartment] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sourceSystem, setSource] = useState('');
  const [metric, setMetric] = useState('');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);

  const q = new URLSearchParams(Object.entries({ departmentId, from, to, sourceSystem }).filter(([, v]) => v));
  const url = `/api/org/${orgId}/analytics/search-quality?${q}`;
  useEffect(() => {
    const c = new AbortController();
    fetch(url, { signal: c.signal, cache: 'no-store' })
      .then(async r => { const b = await r.json(); if (!r.ok) throw Error(b.error || 'Search quality unavailable'); setData(b); setError(''); })
      .catch(e => { if (e.name !== 'AbortError') { setData(null); setError(e.message); } });
    return () => c.abort();
  }, [url]);

  const detailUrl = metric ? `${url}&metric=${encodeURIComponent(metric)}&page=${page}` : null;
  useEffect(() => {
    if (!detailUrl) return;
    const c = new AbortController();
    fetch(detailUrl, { signal: c.signal, cache: 'no-store' })
      .then(async r => { if (!r.ok) throw Error('Unable to load details'); return r.json(); })
      .then(b => setDetail({ ...b, url: detailUrl }))
      .catch(e => { if (e.name !== 'AbortError') setDetail({ error: e.message, url: detailUrl }); });
    return () => c.abort();
  }, [detailUrl]);

  const reset = setter => e => { setter(e.target.value); setPage(1); };
  const detailReady = detail && detail.url === detailUrl;
  const feedback = data ? Object.entries(data.metrics.feedback) : [];
  const feedbackReasons = data ? Object.entries(data.metrics.feedbackReasons || {}) : [];

  return <Layout orgId={orgId}><main className="mx-auto max-w-6xl space-y-6 p-6 text-gray-900 dark:text-gray-100">
    <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Analytics</h1>
    <AnalyticsTabs orgId={orgId} showGovernance={data?.showGovernance} />
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">Department
        <select className={control} value={departmentId} onChange={reset(setDepartment)}>
          <option value="">All permitted departments</option>
          {data?.departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Source
        <select className={control} value={sourceSystem} onChange={reset(setSource)}>
          {SOURCES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">From<input className={control} type="date" value={from} onChange={reset(setFrom)} /></label>
      <label className="flex flex-col gap-1 text-sm">To<input className={control} type="date" value={to} onChange={reset(setTo)} /></label>
      <a className={linkBtn} href={`${url}${q.toString() ? '&' : ''}format=csv`}><Download size={16} />Export CSV</a>
    </div>
    {sourceSystem && <p className="text-xs text-gray-500 dark:text-gray-400">Source filtering counts searches that recorded a source filter. Earlier searches without one are not included.</p>}
    {error && <p role="alert" className="rounded-md border border-red-300 p-3 text-sm text-red-700 dark:border-red-800 dark:text-red-300">{error}</p>}
    {!data && !error && <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="animate-spin" size={18} />Loading search quality…</div>}
    {data && <>
      <p className="text-sm text-gray-600 dark:text-gray-400">Select a measure to see the queries behind it. Rates use searches with query text (repository and knowledge search); confidence uses chat answers.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Object.entries(LABELS).map(([k, label]) => (
          <button type="button" key={k} aria-pressed={metric === k}
            onClick={() => { if (metric === k) { setMetric(''); setDetail(null); } else { setMetric(k); setPage(1); setDetail(null); } }}
            className={`rounded-lg border p-4 text-left dark:border-gray-700 ${metric === k ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/30' : 'border-gray-200'}`}>
            <span className={eyebrow}>{label}</span>
            <strong className="mt-1 block text-2xl font-bold text-gray-900 dark:text-gray-100">{format(k, data.metrics[k])}</strong>
          </button>
        ))}
      </div>

      {metric && <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Queries behind {LABELS[metric]}</h2>
          <div className="flex items-center gap-2">
            <a className={linkBtn} href={`${detailUrl}&format=csv`}><Download size={16} />Export page</a>
            <button type="button" className={linkBtn} onClick={() => { setMetric(''); setDetail(null); }}><X size={16} />Close</button>
          </div>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">Counts are the matching searches or answers per query, not the rate or dwell time itself.</p>
        {!detailReady ? <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="animate-spin" size={18} />Loading…</div>
          : detail.error ? <p role="alert" className="rounded-md border border-red-300 p-3 text-sm text-red-700 dark:border-red-800 dark:text-red-300">{detail.error}</p>
          : <>
            <QueryTable rows={detail.rows} empty="No matching events." />
            <div className="flex items-center justify-end gap-3 text-sm">
              <button className={control} disabled={page <= 1} onClick={() => { setDetail(null); setPage(p => p - 1); }}>Previous</button>
              <span>Page {page}</span>
              <button className={control} disabled={!detail.hasMore} onClick={() => { setDetail(null); setPage(p => p + 1); }}>Next</button>
            </div>
          </>}
      </section>}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">No-result queries</h2>
          <QueryTable rows={data.metrics.noResultQueries} empty="No unsuccessful queries in this selection." />
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Answer feedback</h2>
          <div className={card}>
            {feedback.length ? <div className="flex flex-wrap gap-6">{feedback.map(([k, v]) => <div key={k}><span className={eyebrow}>{k}</span><strong className="mt-1 block text-2xl font-bold">{v}</strong></div>)}</div>
              : <p className="text-sm text-gray-500 dark:text-gray-400">No feedback recorded.</p>}
            {feedbackReasons.length > 0 && <div className="mt-4 border-t border-gray-200 pt-3 dark:border-gray-700">
              <span className={eyebrow}>Not helpful: reasons</span>
              <div className="mt-2 flex flex-wrap gap-6">{feedbackReasons.map(([k, v]) => <div key={k}><span className="block text-sm text-gray-600 dark:text-gray-300">{FEEDBACK_REASONS[k] || k}</span><strong className="mt-1 block text-xl font-bold">{v}</strong></div>)}</div>
            </div>}
          </div>
          <h2 className="pt-2 text-lg font-semibold">Knowledge gaps</h2>
          {data.gaps.length
            ? <ul className="rounded-md border border-gray-200 dark:border-gray-700">{data.gaps.map(g => <Gap key={g.id} gap={g} />)}</ul>
            : <p className="rounded-md border border-gray-200 p-6 text-sm text-gray-500 dark:border-gray-700">No linked knowledge gaps in this selection. The &ldquo;Search knowledge gaps&rdquo; scheduled job fills these.</p>}
        </section>
      </div>
    </>}
  </main></Layout>;
}
