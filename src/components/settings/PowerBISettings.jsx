'use client';
import { useEffect, useState } from 'react';
import { BarChart3, Check, Copy, Loader2 } from 'lucide-react';

const field = 'rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100';
const primaryBtn = 'inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50';
const secondaryBtn = 'inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800';
const pill = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold';

// D-11: organization reporting keys for Power BI (super admin only).
export default function PowerBISettings({ orgId }) {
  const url = `/api/org/${orgId}/reporting-keys`;
  const [rows, setRows] = useState(null);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(url, { cache: 'no-store' })
      .then(async r => { if (!r.ok) throw Error('Unable to load keys'); return r.json(); })
      .then(b => { if (active) setRows(b); })
      .catch(e => { if (active) { setRows([]); setError(e.message); } });
    return () => { active = false; };
  }, [url]);

  async function change(method, id) {
    setBusy(true); setError(''); setKey(''); setCopied(false);
    try {
      const r = await fetch(id ? `${url}?id=${encodeURIComponent(id)}` : url, {
        method,
        ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) } : {}),
      });
      const b = await r.json();
      if (!r.ok) throw Error(b.error || 'Request failed');
      if (b.key) { setKey(b.key); setName(''); }
      const list = await fetch(url, { cache: 'no-store' });
      if (!list.ok) throw Error('Unable to refresh keys');
      setRows(await list.json());
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(key); setCopied(true); } catch { setError('Copy failed; select the key and copy it manually.'); }
  }

  return (
    <section className="mt-6 rounded-xl border border-gray-200 dark:border-gray-700">
      <div className="flex items-start gap-3 border-b border-gray-200 px-4 py-4 dark:border-gray-700">
        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/30">
          <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        </div>
        <div className="min-w-0">
          <p className="font-medium text-gray-900 dark:text-gray-100">Power BI reporting</p>
          <p className="mt-0.5 text-xs text-gray-500">
            Read-only reporting keys for the KMS reporting API (usage metrics, search counts, document metadata and health; no content or query text). See docs/ekp/phase2/POWER_BI_SETUP.md.
          </p>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4">
        <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); change('POST'); }}>
          <input aria-label="Key name" placeholder="Key name, e.g. Power BI — Operations dashboard" className={`${field} min-w-[16rem] flex-1`}
            value={name} onChange={e => setName(e.target.value)} maxLength={100} required />
          <button disabled={busy || !name.trim()} className={primaryBtn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Create key</button>
        </form>

        {key && (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-900/20">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Copy this key now. It will not be shown again.</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded bg-white px-2 py-1 text-xs text-gray-900 dark:bg-gray-900 dark:text-gray-100">{key}</code>
              <button type="button" className={secondaryBtn} onClick={copy}>{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}</button>
              <button type="button" className={secondaryBtn} onClick={() => setKey('')}>Hide</button>
            </div>
          </div>
        )}

        {error && <p role="alert" className="rounded-md border border-red-300 p-3 text-sm text-red-700 dark:border-red-800 dark:text-red-300">{error}</p>}

        {rows === null ? (
          <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Loading keys…</div>
        ) : !rows.length ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">No reporting keys yet.</p>
        ) : (
          <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
            {rows.map(r => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{r.name}</span>
                    <span className={`${pill} ${r.revokedAt ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'}`}>{r.revokedAt ? 'Revoked' : 'Active'}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-gray-500">
                    <code>{r.keyPrefix}…</code> · created {new Date(r.createdAt).toLocaleDateString()} · {r.lastUsedAt ? `last used ${new Date(r.lastUsedAt).toLocaleString()}` : 'never used'}
                  </p>
                </div>
                {!r.revokedAt && (
                  <button type="button" disabled={busy}
                    className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-900/20"
                    onClick={() => { if (window.confirm(`Revoke "${r.name}"? Power BI reports using it will stop refreshing.`)) change('DELETE', r.id); }}>
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
