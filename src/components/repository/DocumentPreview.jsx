"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2 } from "lucide-react";
import SlideDeckViewer from "@/components/documents/SlideDeckViewer";
import { getDocument } from "@/hooks/useDocumentActions";
import { fileExtension, isImageFile, mediaKind } from "@/lib/fileFormats";
import { cn } from "@/lib/utils";
import { hasFile } from "./documentDisplay";

const SPREADSHEETS = [".xlsx", ".xls", ".csv"];

async function loadPreview(doc, signal) {
  const ext = fileExtension(doc.filename);
  if (hasFile(doc) && SPREADSHEETS.includes(ext)) return { kind: "spreadsheet" };

  if (hasFile(doc) && ext === ".pptx") {
    // The deck as designed (rendered slides); until they're ready, the text of each slide.
    const res = await fetch(`/api/documents/${doc.id}/slides`, { signal });
    const slides = await res.json().catch(() => ({}));
    if (slides?.status === "ready" && slides.url) return { kind: "pdf", url: slides.url };
    return { kind: "slides", chunks: (await getDocument(doc.id, signal))?.chunks || [] };
  }

  const data = await getDocument(doc.id, signal);
  if (hasFile(doc) && data?.fileUrl) {
    if (ext === ".pdf") return { kind: "pdf", url: data.fileUrl };
    if (isImageFile(doc.filename)) return { kind: "image", url: data.fileUrl };
    if (mediaKind(doc.filename)) return { kind: mediaKind(doc.filename), url: data.fileUrl };
  }
  // Text, Word, transcripts, pages and assets: the text KMS read.
  return data?.content?.trim() ? { kind: "text", text: data.content } : { kind: "none" };
}

/** A document's content in place, for the split view and the preview dialog. */
export default function DocumentPreview({ document, large = false }) {
  const [state, setState] = useState({ id: null });
  const { id, filename, contentType } = document;

  useEffect(() => {
    const controller = new AbortController();
    loadPreview({ id, filename, contentType }, controller.signal)
      .then((preview) => { if (!controller.signal.aborted) setState({ id, preview }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ id, error: error.message }); });
    return () => controller.abort();
  }, [id, filename, contentType]);

  const { preview, error } = state.id === id ? state : {};
  const height = large ? "h-[75vh]" : "h-[420px]";
  const frame = "w-full rounded-md bg-white shadow-large dark:bg-gray-900";

  if (error || preview?.kind === "none" || preview?.kind === "spreadsheet")
    return (
      <div className={cn("flex flex-col items-center justify-center gap-3 px-6 text-center", large ? height : "h-[240px]")}>
        <p role={error ? "alert" : undefined} className="max-w-sm text-sm text-gray-600 dark:text-gray-300">
          {error
            || (preview.kind === "spreadsheet"
              ? "Spreadsheets open on the document page, where you can see every sheet."
              : "There's nothing to preview for this document yet.")}
        </p>
        <Link
          href={`/document?id=${id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline dark:text-primary-300"
        >
          Open the document page <ArrowUpRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    );

  if (!preview)
    return (
      <div role="status" className={cn("flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400", height)}>
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading preview…
      </div>
    );

  if (preview.kind === "pdf")
    // view=FitH fits the page to the frame's width; the toolbar only fits the large view.
    return <iframe src={`${preview.url}#view=FitH${large ? "" : "&toolbar=0&navpanes=0"}`} title={filename || "Document preview"} className={cn(frame, height)} />;
  if (preview.kind === "image")
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a signed S3 URL or the SharePoint stream
      <img src={preview.url} alt={filename || "Image"} className={cn("mx-auto w-auto max-w-full rounded-md object-contain", large ? "max-h-[75vh]" : "max-h-[420px]")} />
    );
  if (preview.kind === "video")
    return <video src={preview.url} controls preload="metadata" className={cn("w-full rounded-md bg-black", large ? "max-h-[75vh]" : "max-h-[420px]")} />;
  if (preview.kind === "audio")
    return <audio src={preview.url} controls preload="metadata" className="my-10 w-full" />;
  if (preview.kind === "slides")
    return <div className={cn(frame, height, "overflow-y-auto")}><SlideDeckViewer chunks={preview.chunks} /></div>;
  return (
    <div className={cn(frame, height, "overflow-y-auto")} tabIndex={0} role="region" aria-label="Document text">
      <pre className="whitespace-pre-wrap break-words px-8 py-7 font-sans text-sm leading-relaxed text-gray-800 dark:text-gray-200">{preview.text}</pre>
    </div>
  );
}
