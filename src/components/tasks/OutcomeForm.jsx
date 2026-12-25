"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Field, fieldClass } from "@/components/decisions/LogDecisionModal";
import { Button } from "@/components/ui/Button";
import { TASKS_CHANGED_EVENT } from "@/lib/taskList.mjs";
import { cn } from "@/lib/utils";

/**
 * Choose an outcome, say why, save. `options`: [value, label, what happens then];
 * every outcome but the first needs a reason. `onSave` throws to report a failure.
 */
export default function OutcomeForm({ legend, options, submitLabel, reasonLabel = "Reason", onSave, onCancel }) {
  const [choice, setChoice] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const needsReason = Boolean(choice) && choice !== options[0][0];

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(choice, reason.trim());
      window.dispatchEvent(new Event(TASKS_CHANGED_EVENT));
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={saving} className="space-y-2">
        <legend className="mb-2 text-label font-semibold text-gray-700 dark:text-gray-200">{legend}</legend>
        {options.map(([value, label, hint]) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 focus-within:ring-2 focus-within:ring-ring",
              choice === value
                ? "border-primary-600 bg-primary-50 dark:border-primary-400 dark:bg-primary-900/40"
                : "border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800",
            )}
          >
            <input type="radio" name="outcome" value={value} checked={choice === value} onChange={() => setChoice(value)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary-600 outline-none" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">{label}</span>
              <span className="block text-label text-gray-500 dark:text-gray-400">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Field label={`${reasonLabel} (${needsReason ? "required" : "optional"})`}>
        <textarea rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} disabled={saving} required={needsReason} className={fieldClass} />
      </Field>
      {error ? (
        <div role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:bg-red-900/40 dark:text-red-300">
          {error.message}
          {error.missing?.length ? <ul className="mt-1 list-disc pl-5">{error.missing.map((m) => <li key={m}>{m}</li>)}</ul> : null}
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        {onCancel ? <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button> : null}
        <Button type="submit" disabled={saving || !choice || (needsReason && !reason.trim())}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Saving" /> : submitLabel}
        </Button>
      </div>
    </form>
  );
}

export async function postJson(url, data) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || "That wasn't saved. Please try again."), { missing: body.completeness?.missing });
  return body;
}
