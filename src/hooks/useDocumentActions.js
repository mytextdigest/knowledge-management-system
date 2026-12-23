"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/Toast";

async function send(url, body) {
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Something went wrong. Please try again.");
  return data;
}

export async function getDocument(id, signal) {
  const res = await fetch(`/api/documents/${id}`, { signal });
  if (!res.ok) throw new Error("Unable to load this document's file.");
  return res.json();
}

/**
 * What the repository can do with one document. Changes are reported with
 * onChange(documentId, patch), so every view of the document stays in step.
 */
export function useDocumentActions(document, { departments = [], onChange } = {}) {
  const toast = useToast();
  const [pending, setPending] = useState(null);
  const id = document.id;

  async function run(key, action) {
    setPending(key);
    try {
      await action();
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setPending(null);
    }
  }

  return {
    pending,
    download: () => run("download", async () => {
      const data = await getDocument(id);
      const url = data?.fileDownloadUrl || data?.fileUrl;
      if (!url) throw new Error("No file is attached to this document.");
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.filename || "download";
      window.document.body.appendChild(link);
      link.click();
      link.remove();
    }),
    changeLifecycle: (lifecycle) => run("lifecycle", async () => {
      const data = await send(`/api/documents/${id}/lifecycle`, { lifecycle });
      onChange?.(id, { lifecycle: data.lifecycle });
    }),
    saveClassification: ({ category, departmentId }) => run("classification", async () => {
      const updated = await send(`/api/documents/${id}/classification`, {
        category: category || null,
        departmentId: departmentId || null,
        classificationStatus: "published",
      });
      const known = [document.department, document.suggestedDepartment, ...departments];
      onChange?.(id, {
        ...updated,
        department: known.find((d) => d && d.id === updated.departmentId) || null,
        suggestedDepartment: null,
      });
    }),
    dismissLifecycleSuggestion: () => run("dismiss-lifecycle", async () => {
      await send(`/api/documents/${id}/classification`, { dismissLifecycleSuggestion: true });
      onChange?.(id, { lifecycleSuggestion: null, lifecycleSuggestionReason: null });
    }),
    reviewDuplicate: (duplicateId, status) => run(`duplicate-${duplicateId}`, async () => {
      await send(`/api/documents/${id}/duplicates/${duplicateId}`, { status });
      onChange?.(id, { duplicatesAsDocument: document.duplicatesAsDocument.filter((d) => d.id !== duplicateId) });
    }),
    reviewProject: (linkId, status) => run(`project-${linkId}`, async () => {
      await send(`/api/documents/${id}/project-links/${linkId}`, { status });
      onChange?.(id, { projectLinks: document.projectLinks.filter((l) => l.id !== linkId) });
    }),
  };
}
