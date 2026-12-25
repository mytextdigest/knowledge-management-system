"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal, ModalContent, ModalDescription, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";

export const fieldClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";
export function Field({ label, children }) {
  return (
    <label className="flex flex-col items-start gap-1.5">
      <span className="text-label font-semibold text-gray-700 dark:text-gray-200">{label}</span>
      {children}
    </label>
  );
}

function DocumentPicker({ api, value, onChange, disabled }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState({ documents: null, failed: false });

  useEffect(() => {
    if (value) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${api}/documents?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then(({ documents }) => setFound({ documents, failed: false }))
        .catch(() => { if (!controller.signal.aborted) setFound({ documents: null, failed: true }); });
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [api, query, value]);

  if (value)
    return (
      <div className="flex items-center gap-2.5 rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm dark:border-gray-600">
        <FileText className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-gray-900 dark:text-gray-100">{value.filename || "Untitled document"}</span>
        <button type="button" disabled={disabled} onClick={() => onChange(null)} className="font-semibold text-primary-600 hover:underline dark:text-primary-300">Change</button>
      </div>
    );

  return (
    <div className="space-y-2">
      <input type="search" aria-label="Find the source document" placeholder="Find a document by name" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} className={fieldClass} />
      <div className="max-h-44 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700" aria-live="polite">
        {found.failed ? <p className="p-3 text-label text-red-600 dark:text-red-300">Couldn&apos;t load documents. Type again to retry.</p>
          : !found.documents ? <p className="p-3 text-label text-gray-500 dark:text-gray-400">Loading documents…</p>
          : !found.documents.length ? <p className="p-3 text-label text-gray-500 dark:text-gray-400">{query.trim() ? "No document with this name that you can log decisions for." : "There is no document you can log decisions for."}</p>
          : (
            <ul>
              {found.documents.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => onChange(d)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-gray-900 hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none dark:text-gray-100 dark:hover:bg-gray-800 dark:focus-visible:bg-gray-800">
                    <span className="min-w-0 flex-1 truncate">{d.filename || "Untitled document"}</span>
                    <span className="max-w-40 shrink-0 truncate text-xs text-gray-500 dark:text-gray-400">{d.projectName || d.departmentName || "Org-wide"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </div>
  );
}

const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD

/** Reviewers add a decision KMS missed. It is active at once: entering it is the review. */
export default function LogDecisionModal({ orgId, onClose, onLogged }) {
  const api = `/api/org/${encodeURIComponent(orgId)}/decisions`;
  const [document, setDocument] = useState(null);
  const [form, setForm] = useState({ statement: "", rationale: "", decidedAt: today() });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const ready = Boolean(form.statement.trim() && document);

  async function submit(e) {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: document.id, statement: form.statement, rationale: form.rationale || null, decidedAt: form.decidedAt || null }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error);
      onLogged(body);
    } catch (err) {
      setError(err.message || "The decision wasn't saved. Please try again.");
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} closeOnOverlayClick={false} className="max-h-[90vh] overflow-y-auto">
      <ModalHeader>
        <ModalTitle className="pr-10">Log decision</ModalTitle>
        <ModalDescription>Everyone who can open the source document will see it.</ModalDescription>
      </ModalHeader>
      <ModalContent>
        <form onSubmit={submit} className="space-y-4">
          <Field label="What was decided">
            <textarea autoFocus rows={2} maxLength={2000} required value={form.statement} onChange={set("statement")} disabled={saving} placeholder="e.g. Inspect grounding clusters every 12 months instead of 18" className={fieldClass} />
          </Field>
          <Field label="Why (optional)">
            <textarea rows={3} maxLength={4000} value={form.rationale} onChange={set("rationale")} disabled={saving} className={fieldClass} />
          </Field>
          <Field label="Decided on">
            <input type="date" value={form.decidedAt} onChange={set("decidedAt")} disabled={saving} className={cn(fieldClass, "w-auto")} />
          </Field>
          <div className="space-y-1.5">
            <p className="text-label font-semibold text-gray-700 dark:text-gray-200">Source document</p>
            <DocumentPicker api={api} value={document} onChange={setDocument} disabled={saving} />
          </div>
          {error ? <p role="alert" className="text-label text-red-600 dark:text-red-300">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={!ready || saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Saving" /> : "Log decision"}</Button>
          </div>
        </form>
      </ModalContent>
    </Modal>
  );
}
