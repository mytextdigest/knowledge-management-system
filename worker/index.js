import "dotenv/config";
import {
  SQSClient,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  SendMessageCommand,
  ChangeMessageVisibilityCommand,
} from "@aws-sdk/client-sqs";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { join as joinPath } from "node:path";
import { extractPdfText } from "./extractPdf.js";
import { extractSpreadsheetChunks } from "./extractSpreadsheet.js";
import { extractPptxChunks } from "./extractPptx.js";
import { runOCR } from "./runOcr.js";
import { extractImage, UnreadableImage } from "./extractImage.js";
import mammoth from "mammoth";
import { PrismaClient } from "@prisma/client";
import OpenAI from "openai";
import nodemailer from "nodemailer";
import {
  createStructuredSummary,
  summarizeChunks,
  extractEntities,
  isRetrospectiveShaped,
  extractLessons,
} from "./summarize.js";
import { extractDecisionsV2 } from "./decisions.js";
import { reconcileDecisions } from "./reconcileDecisions.js";
import { getOpenAIForDocument } from "./openai.js";
import { detectConflictsForDocument } from "./detectConflicts.js";
import { emitDocumentEvent } from "../src/lib/watch/events.js";
import { processClusterJobWorker } from "./cluster.js";
import {
  classifyDocument,
  computeContentHash,
  detectDocumentDuplicates,
} from "./classify.js";
import { processKnowledgeContext } from "./knowledgeContext.js";
import { decrypt, encrypt } from "../src/lib/crypto.js";
import {
  getAppOnlyToken,
  downloadDriveItemContent,
  fetchDriveItemContent,
  getDriveDelta,
  getDriveItemFields,
  getSitePage,
  listSitePages,
} from "../src/lib/msGraph.js";
import {
  WIKI_LIBRARY,
  classicPageText,
  findPageLibraries,
  isPageItem,
  pageLibrariesOf,
  pageToText,
} from "../src/lib/connectors/sharepointPages.js";
import { resolveDriveId } from "../src/lib/connectors/sharepointLocate.js";
import {
  sharePointSettings,
  exceedsSizeLimit,
} from "../src/lib/connectors/sharepointSettings.js";
import { getConnector } from "../src/lib/connectors/index.js";
import {
  createAclResolver,
  aclWriteData,
} from "../src/lib/connectors/sharepointAcl.js";
import {
  refreshSiteAcls,
  siteGroupFingerprint,
} from "../src/lib/connectors/sharepointAclRefresh.js";
import { syncServiceNow } from "../src/lib/connectors/servicenowSync.js";
import {
  tooLargeFileWrites,
  isTooLargeToIndex,
  TOO_LARGE,
} from "../src/lib/connectors/sharepointLargeFiles.js";
import {
  pipelineState,
  firstMissingStage,
  STAGE_LABELS,
} from "../src/lib/documentPipeline.js";
import { slidePreviewKey, isSlideDeck } from "../src/lib/slidePreview.js";
import { renderPptxToPdf, SlideRenderUnavailable } from "./renderSlides.js";
import { thumbnailKey, thumbnailKind } from "../src/lib/thumbnails.js";
import {
  imageThumbnail,
  pdfThumbnail,
  embeddedPptxThumbnail,
  videoThumbnail,
  ThumbnailToolUnavailable,
} from "./thumbnails.js";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSourceTagReader } from "../src/lib/connectors/sharepointSourceTags.js";
import { createTaxonomyAwareSourceTagReader } from "../src/lib/taxonomy/import/sharepointWorkerBridge.mjs";
import { getFieldMap } from "../src/lib/taxonomy/import/sourceTagMap.mjs";
import { urlHash } from "../src/lib/analytics/linkHealth.mjs";
import { sendSyncDigestEmail } from "../src/lib/mailer.js";
import { startScheduler } from "./scheduler.js";
import { defaultOwnerId } from "../src/lib/governance/defaultOwner.js";
import {
  checkFileFormat,
  fileExtension,
  isImageFile,
  isMediaFile,
  playableContentType,
} from "../src/lib/fileFormats.js";
import {
  parseVtt,
  parseWordTranscript,
  chunkTranscript,
  transcriptText,
} from "../src/lib/transcripts.js";
import {
  refreshAutoLinks,
  mayBeTranscript,
  UPLOAD_WINDOW_DAYS,
} from "../src/lib/transcriptLinking.js";
import {
  withTempDir,
  streamToFile,
  probeMedia,
  watchMemory,
  toNodeReadable,
  MediaToolsUnavailable,
  NotEnoughDiskSpace,
  removeStaleTempDirs,
} from "./media.js";
import { AUDIT_EVENTS } from "../src/lib/audit/events.js";
import { createMediaJobs } from "./transcription.js";
import { dropGeneratedTranscript } from "../src/lib/generatedTranscript.js";

const QUEUE_URL = process.env.SQS_QUEUE_URL;
const S3_BUCKET = process.env.S3_BUCKET;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const sqs = new SQSClient({});
const s3 = new S3Client({});
const prisma = new PrismaClient();
// E-10/E-11: transcription and chapters (worker/transcription.js).
const mediaJobs = createMediaJobs({
  prisma,
  sqs,
  queueUrl: QUEUE_URL,
  openDocumentStream,
});
// const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const CHUNK_OVERLAP_RATIO = 0.15;

// text-embedding-3-small's real limit is 8191 tokens (~30k+ chars) — this is
// just a defensive cap, not a tuning knob. Actual chunk sizes (see
// processChunkJob) are far below it, so it should never actually truncate.
const MAX_EMBEDDING_INPUT_CHARS = 30000;

function chunkText(text, size = 2000, overlap = 0) {
  const chunks = [];
  const step = Math.max(1, size - overlap);

  for (let i = 0; i < text.length; i += step) {
    chunks.push(text.slice(i, i + size));
    if (i + size >= text.length) break;
  }

  return chunks;
}

function sanitizeText(input) {
  if (!input) return "";

  return (
    input
      // Remove replacement chars
      .replace(/\uFFFD/g, "")
      // Remove control chars except newline + tab
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      // Neutralize orphaned backslashes (CRITICAL)
      .replace(/\\(?![\\ntbrfux])/g, "")
      // Normalize unicode
      .normalize("NFC")
  );
}

function forceValidUTF8(input) {
  if (!input) return "";
  return Buffer.from(input, "utf8").toString("utf8");
}

function startTimer(label, meta = {}) {
  const start = Date.now();
  console.log(`⏱️ START ${label}`, meta);

  return () => {
    const durationMs = Date.now() - start;
    console.log(`⏱️ END ${label} — ${(durationMs / 1000).toFixed(2)}s`, meta);
    return durationMs;
  };
}

// E11.1: PowerPoint files the worker can never read, and the status they get.
// Documents with no file: their text is the document (pages, articles, E14 assets).
const TEXT_CONTENT_TYPES = new Set(["page", "article", "asset"]);

const UNREADABLE_PPTX = {
  PPTX_PROTECTED: "password_protected",
  PPTX_INVALID: "unreadable_file",
};

async function processChunkJob(job) {
  const { docId, s3Key, filename, visibility = "private", projectId } = job;
  console.log(`🟦 CHUNK JOB: ${docId} (${visibility})`);
  const endTotal = startTimer("CHUNK JOB TOTAL", { docId });

  const chunkSize = visibility === "public" ? 2500 : 2000;
  const chunkOverlap = Math.round(chunkSize * CHUNK_OVERLAP_RATIO);
  const BATCH_SIZE = 20; // SAFE for Prisma + Postgres

  // -----------------------------
  // 1. Mark extracting
  // -----------------------------
  const existingDoc = await prisma.document.findUnique({
    where: { id: docId },
  });

  if (!existingDoc) {
    throw new Error(`Document ${docId} not found (aborting chunk job)`);
  }
  // E11.6: a recording is streamed to disk, never read into memory.
  if (isMediaFile(filename))
    return processRecording(existingDoc, s3Key, filename);

  // A-24: a file above the size limit is never downloaded, even on a reprocess.
  if (isTooLargeToIndex(existingDoc)) {
    console.log(`⏭️ CHUNK JOB skipped: ${docId} is above the size limit`);
    return;
  }

  await prisma.document.update({
    where: { id: docId },
    data: {
      status: "extracting",
      classificationStatus: "pending_classification",
    },
  });

  // -----------------------------
  // 2. Download file
  // -----------------------------
  const endDownload = startTimer("DOWNLOAD", { docId });
  const buffer = await getDocumentBytes(existingDoc, s3Key);
  endDownload();

  // -----------------------------
  // 3. Extract + sanitize text
  // -----------------------------
  let rawText = "";
  let sheetChunks = null; // set for spreadsheet and PowerPoint docs — bypasses generic chunkText()

  const endExtract = startTimer("TEXT EXTRACTION", { docId, filename });

  // SharePoint pages (A-15), ServiceNow articles (A-17) and assets written
  // from a template (E14) arrive as text.
  const isPage = TEXT_CONTENT_TYPES.has(existingDoc.contentType);
  const ext = fileExtension(filename); // lower-case: "Deck.PDF" is a PDF too
  const isSpreadsheet = [".xlsx", ".xls", ".csv"].includes(ext);

  if (isPage) {
    rawText = buffer.toString("utf8");
    endExtract();
  } else if (isSpreadsheet) {
    const { chunks: extractedChunks, fullText } = extractSpreadsheetChunks(
      buffer,
      filename,
      chunkSize,
    );
    sheetChunks = extractedChunks;
    rawText = fullText;
    endExtract();
  } else if (ext === ".pdf") {
    rawText = await extractPdfText(buffer);

    // Detect scanned PDF: text layer is absent or too short to be useful
    const isLikelyScanned = !rawText || rawText.trim().length < 50;

    if (isLikelyScanned) {
      endExtract();
      console.log(`⚠️  Scanned PDF detected for doc ${docId} — starting OCR`);

      await prisma.document.update({
        where: { id: docId },
        data: { status: "running_ocr" },
      });

      const endOcr = startTimer("OCR", { docId });
      try {
        const { fullText } = await runOCR(buffer);
        rawText = fullText;
      } catch (err) {
        console.error("❌ OCR failed:", err.message);
        await prisma.document.update({
          where: { id: docId },
          data: { status: "ocr_failed" },
        });
        throw Object.assign(err, { errorCode: "OCR_FAILED" });
      }
      endOcr();
    } else {
      endExtract();
    }
  } else if (ext === ".pptx") {
    // E11.1: one chunk per slide (title + body + notes), metadata.slide for citations.
    try {
      const { chunks: slideChunks, fullText } = await extractPptxChunks(buffer);
      sheetChunks = slideChunks;
      rawText = fullText;
    } catch (err) {
      endExtract();
      if (!UNREADABLE_PPTX[err.errorCode]) throw err;
      // Retrying can't help: stop with a status the document cards explain.
      console.warn(`⚠️ ${filename}: ${err.message}`);
      await prisma.document.update({
        where: { id: docId },
        data: { status: UNREADABLE_PPTX[err.errorCode] },
      });
      return;
    }
    endExtract();
  } else if (isImageFile(filename)) {
    // E11.2: OCR text plus an AI description, one document text.
    endExtract();
    await prisma.document.update({
      where: { id: docId },
      data: { status: "running_ocr" },
    });
    const endImage = startTimer("IMAGE (OCR + description)", { docId });
    let image;
    try {
      image = await extractImage(buffer, {
        filename,
        getOpenAI: () => getOpenAIForDocument(docId),
      });
    } catch (err) {
      endImage();
      if (!(err instanceof UnreadableImage)) throw err;
      // Retrying can't help: stop with a status the document cards explain.
      console.warn(`⚠️ ${filename}: ${err.message}`);
      await prisma.document.update({
        where: { id: docId },
        data: { status: "unreadable_file" },
      });
      return;
    }
    endImage();
    console.log(
      `🖼️ ${filename}: ${image.width}×${image.height}, OCR ${image.ocrText.length} chars, description ${image.description.length} chars`,
    );
    if (!image.text) {
      // No words in it and no description (no OpenAI key, or the call failed): nothing to search.
      await prisma.document.update({
        where: { id: docId },
        data: { status: "no_text_found" },
      });
      await queueThumbnail(docId);
      return;
    }
    rawText = image.text;
    sheetChunks = chunkText(image.text, chunkSize, chunkOverlap).map(
      (text) => ({
        text,
        metadata: {
          kind: "image",
          ocr: Boolean(image.ocrText),
          description: Boolean(image.description),
        },
      }),
    );
  } else if (ext === ".txt") {
    rawText = buffer.toString("utf8");
    endExtract();
  } else if (ext === ".vtt") {
    // E11.5: a meeting transcript, chunked by time ("12:34" citations).
    sheetChunks = chunkTranscript(parseVtt(buffer.toString("utf8")));
    rawText = transcriptText(sheetChunks);
    endExtract();
  } else if (ext === ".docx") {
    const result = await mammoth.extractRawText({ buffer });
    rawText = result.value;
    // E11.5: a Teams Word transcript ("Jane Smith   0:03" turns) is chunked by time too.
    const cues = parseWordTranscript(rawText);
    if (cues) {
      sheetChunks = chunkTranscript(cues);
      rawText = transcriptText(sheetChunks);
    }
    endExtract();
  } else {
    endExtract();
  }

  let text = forceValidUTF8(sanitizeText(rawText));

  // Text written in KMS (pages, articles, E14 assets) can be short and still
  // real, and an image's OCR text can be a short label (checked above): only
  // empty text fails. A file needs 50 characters, so a scan whose OCR found
  // nothing, or a file that yields junk, isn't indexed as if it had been read.
  const minTextLength = isPage || isImageFile(filename) ? 1 : 50;
  if (!text || text.length < minTextLength) {
    await prisma.document.update({
      where: { id: docId },
      data: { status: "chunk_failed" },
    });
    // A retry reads the same bytes and gets the same text. Stop here rather
    // than throw: the queue has no dead-letter queue, so SQS would retry the
    // job every 10 minutes until the message expires.
    console.warn(
      `⚠️ CHUNK JOB stopped: ${docId} has ${text ? `only ${text.length} characters of` : "no"} text`,
    );
    return;
  }

  await prisma.document.update({
    where: { id: docId },
    data: { content: text },
  });

  // -----------------------------
  // 4. Prepare chunks
  // -----------------------------
  const chunks = sheetChunks
    ? sheetChunks
        .map((c) => ({
          text: forceValidUTF8(sanitizeText(c.text)),
          metadata: c.metadata,
        }))
        .filter((c) => c.text.length > 0)
    : chunkText(text, chunkSize, chunkOverlap)
        .map((c) => forceValidUTF8(sanitizeText(c)))
        .filter((c) => c.length > 0)
        .map((c) => ({ text: c, metadata: null }));

  if (chunks.length === 0) {
    await prisma.document.update({
      where: { id: docId },
      data: { status: "chunk_failed" },
    });
    throw new Error(`No valid chunks generated for doc ${docId}`);
  }

  // -----------------------------
  // 5. Insert chunks (atomic)
  // -----------------------------
  try {
    // Preserve chunk IDs referenced by decisions and other features.
    // No composite unique constraint exists, so reject ambiguous legacy rows.
    // Serialize chunk writes for the same document across worker processes.
    // Transaction-scoped advisory lock requires no schema migration.
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${docId}))`; // returns void: $queryRaw can't deserialize it
        const existingChunks = await tx.chunk.findMany({
          where: { documentId: docId },
          select: { id: true, chunkIndex: true },
        });
        const byIndex = new Map();
        for (const row of existingChunks) {
          if (row.chunkIndex == null || byIndex.has(row.chunkIndex)) {
            throw new Error(
              `Ambiguous existing chunks for document ${docId}; manual review required`,
            );
          }
          byIndex.set(row.chunkIndex, row.id);
        }
        // E14: an edited draft asset can get shorter; its extra chunks go
        // (decision evidence pointing at them is set to null by the schema).
        if (existingDoc.contentType === "asset") {
          const extra = [...byIndex.entries()]
            .filter(([index]) => index >= chunks.length)
            .map(([, id]) => id);
          if (extra.length) {
            await tx.chunk.deleteMany({ where: { id: { in: extra } } });
            for (const [index] of [...byIndex.entries()].filter(
              ([index]) => index >= chunks.length,
            ))
              byIndex.delete(index);
          }
        }
        if (
          [...byIndex.keys()].some(
            (index) => index >= chunks.length || index < 0,
          )
        ) {
          throw new Error(
            `Document ${docId} has stale chunk indices; manual review required`,
          );
        }

        for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
          const batch = chunks.slice(i, i + BATCH_SIZE);
          for (let j = 0; j < batch.length; j++) {
            const index = i + j;
            const data = { text: batch[j].text, metadata: batch[j].metadata };
            const existingId = byIndex.get(index);
            if (existingId) {
              await tx.chunk.update({ where: { id: existingId }, data });
            } else {
              const created = await tx.chunk.create({
                data: { documentId: docId, chunkIndex: index, ...data },
              });
              byIndex.set(index, created.id);
            }
          }
        }
      },
      { maxWait: 10000, timeout: 120000 },
    );
  } catch (err) {
    console.error("❌ Chunk insertion failed", {
      docId,
      totalChunks: chunks.length,
      failedAtBatch: Math.floor(chunks.length / BATCH_SIZE),
      error: err.message,
    });

    await prisma.document.update({
      where: { id: docId },
      data: { status: "chunk_failed" },
    });

    // IMPORTANT: fail hard → SQS retry
    throw err;
  }

  // -----------------------------
  // 6. Mark chunked
  // -----------------------------
  await prisma.document.update({
    where: { id: docId },
    data: { status: "chunked" },
  });

  // E11.5: a transcript is linked to the recording next to it.
  if (mayBeTranscript(filename)) await linkTranscripts(docId);

  // -----------------------------
  // 7. Notify user (optional)
  // -----------------------------
  const doc = await prisma.document.findUnique({
    where: { id: docId },
    include: { user: true },
  });

  if (doc?.user?.email) {
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: doc.user.email,
        subject: "Chat is Ready",
        html: `
          <p>Your document <strong>${filename}</strong> is ready for chat.</p>
          <p>Embeddings are being generated in the background.</p>
        `,
      });
    } catch (mailError) {
      console.error("Non-fatal chunk notification failure:", mailError.message);
    }
  }

  // A stored deck also gets its slides rendered (in parallel with embedding).
  // The chunk job runs whenever a deck's content is (re)read: a new upload, a
  // replaced file or new version, a changed file from SharePoint. So the
  // previous slides are dropped first; until the new ones are ready the page
  // shows the text view rather than old slides.
  if (isSlideDeck(filename) && (s3Key || existingDoc.filePath)) {
    await deleteSlidePreview(docId);
    await queueSlidePreview(docId); // its thumbnail follows the render
  }
  // E13.3: the card's thumbnail, made again from the new content.
  const thumbKind = thumbnailKind(filename);
  if (
    (thumbKind === "pdf" || thumbKind === "image") &&
    (s3Key || existingDoc.filePath)
  )
    await queueThumbnail(docId);
  else if (!thumbKind && existingDoc.thumbnailPath)
    await deleteThumbnail(docId);

  // -----------------------------
  // 8. Enqueue embedding job
  // -----------------------------
  await sqs.send(
    new SendMessageCommand({
      QueueUrl: QUEUE_URL,
      MessageBody: JSON.stringify({
        type: "embed",
        docId,
        filename,
        projectId: projectId || existingDoc.projectId,
      }),
    }),
  );

  console.log(`✅ Chunk job complete: ${docId}`);
  endTotal();
}

async function processEmbeddingJob(job) {
  const { docId, filename, projectId } = job;
  console.log(`🟧 EMBEDDING JOB: ${docId}`);

  const openai = await getOpenAIForDocument(docId);

  const endEmbeddingTotal = startTimer("EMBEDDING JOB TOTAL", { docId });

  await prisma.document.update({
    where: { id: docId },
    data: { status: "embedding" },
  });

  const chunks = await prisma.chunk.findMany({
    where: { documentId: docId },
    orderBy: { chunkIndex: "asc" },
  });

  // Loop through & create embeddings
  for (const chunk of chunks) {
    const emb = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: chunk.text.slice(0, MAX_EMBEDDING_INPUT_CHARS),
    });

    const embVec = emb.data[0].embedding;
    await prisma.chunk.update({
      where: { id: chunk.id },
      data: { embedding: embVec },
    });

    const embStr = JSON.stringify(embVec);
    await prisma.$executeRaw`UPDATE "Chunk" SET "embedding_vec" = ${embStr}::vector WHERE id = ${chunk.id}`;
  }

  // Mark as embedded and persist a normalized content hash for exact duplicate checks.
  const embeddedDoc = await prisma.document.findUnique({
    where: { id: docId },
    select: { content: true },
  });
  await prisma.document.update({
    where: { id: docId },
    data: {
      status: "embedded",
      contentHash: computeContentHash(embeddedDoc?.content),
    },
  });

  // Duplicate detection is advisory and non-blocking. It uses existing embeddings,
  // so it adds no LLM call and cannot reject the upload.
  try {
    const matches = await detectDocumentDuplicates({
      prisma,
      documentId: docId,
    });
    console.log(
      `🟨 Duplicate scan for ${docId}: ${matches.length} possible match(es)`,
    );
  } catch (err) {
    console.error("⚠️ Duplicate detection failed (non-fatal):", err.message);
  }

  // Enqueue summarization (pass projectId forward for cluster job)
  await sqs.send(
    new SendMessageCommand({
      QueueUrl: QUEUE_URL,
      MessageBody: JSON.stringify({
        type: "summarize",
        docId,
        filename,
        projectId,
      }),
    }),
  );

  console.log(`✅ Embedding complete: ${docId}`);
  endEmbeddingTotal();
}

async function processSummarizationJob(job) {
  const { docId, filename, projectId, regenerate = false } = job;

  const openai = await getOpenAIForDocument(docId);
  // regenerate defaults to false if not provided
  const endSummaryTotal = startTimer("SUMMARY TOTAL", {
    docId,
    regenerate,
  });

  console.log(`🟩 SUMMARY JOB: ${docId} (regenerate = ${regenerate})`);

  // Update status → summarizing
  await prisma.document.update({
    where: { id: docId },
    data: { status: "summarizing" },
  });

  // Load chunks
  const chunks = await prisma.chunk.findMany({
    where: { documentId: docId },
    orderBy: { chunkIndex: "asc" },
  });

  // Decide which text to summarize:
  // - Regenerate mode: Prefer existing summaries → use them as input (if available)
  // - Normal mode: Always use raw text
  const chunkTexts = regenerate
    ? chunks.map((c) => c.summary || c.text || "")
    : chunks.map((c) => c.text || "");

  console.log(
    `📄 Summarizing ${chunkTexts.length} chunks (regenerate: ${regenerate})`,
  );

  if (!chunkTexts.length || chunkTexts.every((text) => !text.trim())) {
    throw new Error(`Cannot summarize document ${docId}: no readable chunks`);
  }

  // Generate per-chunk summaries
  const chunkSummaries = await summarizeChunks(openai, chunkTexts, filename);

  // Save chunk summaries
  for (let i = 0; i < chunkSummaries.length; i++) {
    await prisma.chunk.updateMany({
      where: { documentId: docId, chunkIndex: i },
      data: { summary: chunkSummaries[i] },
    });
  }

  // Final structured summary
  const structured = await createStructuredSummary(
    openai,
    chunkSummaries,
    filename,
  );

  // Rank 4 FR-1/FR-2: one combined LLM call produces category and optional
  // department suggestion. This is advisory and never overwrites an explicitly
  // selected department. Classification failure must not block summarization.
  try {
    const docForClassification = await prisma.document.findUnique({
      where: { id: docId },
      select: { content: true },
    });
    const classification = await classifyDocument({
      prisma,
      openai,
      documentId: docId,
      filename,
      text: docForClassification?.content || chunkTexts.join("\n"),
      summary: JSON.stringify(structured),
    });
    console.log(`🏷️ Classification for ${docId}:`, classification);
  } catch (err) {
    console.error(
      "⚠️ Automatic classification failed (non-fatal):",
      err.message,
    );
    await prisma.document.update({
      where: { id: docId },
      data: { classificationStatus: "needs_review" },
    });
  }

  // FR-P2-2: entity extraction (people/projects/departments/systems named in
  // the document), alongside the summary calls above. Re-run on regenerate
  // too — deleteMany + createMany keeps this idempotent either way.
  const entities = await extractEntities(openai, chunkSummaries, filename);
  await prisma.entity.deleteMany({ where: { documentId: docId } });
  if (entities.length > 0) {
    await prisma.entity.createMany({
      data: entities.map((e) => ({
        documentId: docId,
        name: e.name,
        type: e.type,
      })),
    });
  }

  // Decision Extraction v2 (docs/tier-2/REQUIREMENTS_DECISION_EXTRACTION_V2_HITL.md).
  // Unlike every other extractor in this job, this one reads raw chunk text
  // (`chunks`, loaded above), not chunk summaries — implicit-decision
  // language ("I've created the migration tickets") doesn't survive
  // per-chunk summarization. category comes from classifyDocument above
  // (Policy/SOP mode, Decision 3) — re-fetched fresh here so this works the
  // same whether classification just succeeded or fell back to
  // needs_review. Every extracted decision lands "pending" (DX-J cutover,
  // Decision 1: nothing auto-activates) and regenerate reconciles instead of
  // wiping (FR-3), so a reviewer's prior confirm/reject/edit survives a
  // regenerate untouched — see worker/reconcileDecisions.js.
  const docForDecisions = await prisma.document.findUnique({
    where: { id: docId },
    select: { category: true },
  });
  try {
    const newDecisions = await extractDecisionsV2(openai, {
      chunks,
      filename,
      category: docForDecisions?.category || null,
    });
    const decisionStats = await reconcileDecisions(prisma, {
      docId,
      newDecisions,
    });
    console.log(
      `🧭 Decisions for ${docId}: ${decisionStats.created} new (pending), ${decisionStats.matched} matched existing, ${decisionStats.deletedUnreviewed} unreviewed pending row(s) replaced`,
    );
  } catch (err) {
    // Non-fatal, same reasoning as lesson/conflict extraction below: an
    // extraction hiccup shouldn't sink the summary/entities this job
    // already produced. reconcileDecisions only ever deletes unreviewed
    // pending rows, so a failure here can't silently discard reviewed work.
    console.error("⚠️ Decision extraction v2 failed (non-fatal):", err.message);
  }

  // Rank 11 FR-3: lesson extraction, advisory only — chained onto this same
  // summarization stage rather than a new job type (per this project's
  // "don't build two parallel systems" rule). Cheap keyword pre-filter first
  // (isRetrospectiveShaped) so the extra LLM call only runs for documents
  // that actually read like a retrospective/post-mortem, keeping the
  // no-more-than-one-extra-call-per-document cost budget. Wrapped in
  // try/catch and non-fatal, same reasoning as conflict detection below — an
  // LLM hiccup here shouldn't sink the summary/decisions/entities already
  // produced. Always lands as status "draft"/source "extracted": a human
  // must review and publish before it's used as chat grounding or shown to
  // anyone beyond this project/department's own feed (see FR-6).
  await prisma.lesson.deleteMany({
    where: { documentId: docId, source: "extracted", status: "draft" },
  });
  if (isRetrospectiveShaped(filename, chunkSummaries)) {
    try {
      const docForLessons = await prisma.document.findUnique({
        where: { id: docId },
        select: { orgId: true, departmentId: true, userId: true },
      });
      if (docForLessons?.orgId) {
        const lessons = await extractLessons(openai, chunkSummaries, filename);
        for (const l of lessons) {
          await prisma.lesson.create({
            data: {
              orgId: docForLessons.orgId,
              projectId: projectId || null,
              departmentId: docForLessons.departmentId || null,
              documentId: docId,
              topic: l.topic,
              whatHappened: l.whatHappened,
              whatWorked: l.whatWorked,
              whatDidntWork: l.whatDidntWork,
              recommendation: l.recommendation,
              authorUserId: docForLessons.userId,
              source: "extracted",
              status: "draft",
            },
          });
        }
        if (lessons.length > 0)
          console.log(
            `💡 Extracted ${lessons.length} draft lesson(s) for ${docId}`,
          );
      }
    } catch (err) {
      console.error("⚠️ Lesson extraction failed (non-fatal):", err.message);
    }
  }

  // FR-P2-10: conflict detection, scoped to this document vs. others sharing
  // its department/project (chunks are already embedded by this point in the
  // pipeline — embed runs before summarize). Clear this doc's stale conflicts
  // first so a regenerate that changes the content doesn't leave a flag that
  // no longer applies. Wrapped in try/catch and non-fatal: an LLM hiccup here
  // shouldn't block the summary/decisions/entities this job already produced,
  // unlike the earlier extraction calls which are allowed to fail the job.
  await prisma.documentConflict.deleteMany({
    where: { OR: [{ documentAId: docId }, { documentBId: docId }] },
  });
  try {
    const { reviewed, flagged } = await detectConflictsForDocument(
      prisma,
      openai,
      docId,
    );
    console.log(
      `🔺 Conflict scan for ${docId}: reviewed ${reviewed}, flagged ${flagged}`,
    );
  } catch (err) {
    console.error("⚠️ Conflict detection failed (non-fatal):", err.message);
  }

  // Save document summary.
  // For first-time processing: set status to "clustering" (cluster job will set "ready").
  // For regeneration: set status to "ready" immediately (no re-clustering needed).
  await prisma.document.update({
    where: { id: docId },
    data: {
      summary: JSON.stringify(structured),
      status: regenerate ? "ready" : "clustering",
    },
  });

  // Re-run the advisory duplicate scan after summarization. Two identical
  // uploads can enter embedding in parallel; the first scan may occur before
  // the other candidate has finished persisting embeddings/hash. This second,
  // still non-blocking pass closes that race without delaying ingestion.
  try {
    const matches = await detectDocumentDuplicates({
      prisma,
      documentId: docId,
    });
    console.log(
      `🟨 Final duplicate scan for ${docId}: ${matches.length} possible match(es)`,
    );
  } catch (err) {
    console.error(
      "⚠️ Final duplicate detection failed (non-fatal):",
      err.message,
    );
  }

  // Load user details
  const doc = await prisma.document.findUnique({
    where: { id: docId },
    include: { user: true },
  });

  // Notifications must never block downstream clustering.
  try {
    // No email? Skip
    if (!doc?.user?.email) {
      console.log("⚠️ No user email found, skipping notification");
    } else {
      // -------------------------------------------
      // 📬 DIFFERENT EMAILS FOR regenerate vs normal
      // -------------------------------------------

      if (regenerate) {
        // 🔁 REGENERATED SUMMARY
        await transporter.sendMail({
          from: process.env.EMAIL_FROM,
          to: doc.user.email,
          subject: "Your Summary Has Been Regenerated ✔",
          html: `
          <p>Hello,</p>
          <p>Your document <strong>${filename}</strong> has a newly regenerated summary.</p>
          <p>You can now review the improved structured summary in your dashboard.</p>
          <p>— Knowledge Management System</p>
        `,
        });

        console.log(`📧 Regeneration email sent to ${doc.user.email}`);
      } else {
        // 🆕 FIRST-TIME FULL PROCESSING
        await transporter.sendMail({
          from: process.env.EMAIL_FROM,
          to: doc.user.email,
          subject: "Document Fully Processed ✔",
          html: `
          <p>Your document <strong>${filename}</strong> has been fully processed.</p>
          <p>High-level summary and improved chat are now available.</p>
          <p>— Knowledge Management System</p>
        `,
        });

        console.log(`📧 Completion email sent to ${doc.user.email}`);
      }
    }
  } catch (mailError) {
    console.error("Non-fatal summary notification failure:", mailError.message);
  }

  // Enqueue clustering for first-time documents (not regeneration)
  if (!regenerate) {
    await sqs.send(
      new SendMessageCommand({
        QueueUrl: QUEUE_URL,
        MessageBody: JSON.stringify({
          type: "cluster",
          docId,
          filename,
          projectId,
        }),
      }),
    );
    console.log(`🔗 Cluster job enqueued for: ${docId}`);
  }

  console.log(
    `✅ Summarization complete: ${docId} (regenerate: ${regenerate})`,
  );
  endSummaryTotal();
}

// -----------------------------------------------------------------------
// Rank 3 — SharePoint sync (Task 7-C). FR-3's MVP slice: a manual "Sync Now"
// trigger only (the API route enqueues this job and returns immediately,
// per the NFR that sync work never runs inline with the request).
// -----------------------------------------------------------------------

// Re-mints the app-only token if it's expiring soon — client-credentials
// tokens have no refresh token, they're just re-requested with the same
// client_id/secret against the org's tenant.
async function ensureFreshAppOnlyToken(integration) {
  const REFRESH_BUFFER_MS = 2 * 60 * 1000;
  if (
    new Date(integration.tokenExpiry).getTime() - Date.now() >
    REFRESH_BUFFER_MS
  ) {
    return decrypt(integration.accessToken);
  }
  const tenantId = integration.scopeConfig?.tenantId;
  const { accessToken, expiresIn } = await getAppOnlyToken(tenantId);
  await prisma.orgIntegration.update({
    where: { id: integration.id },
    data: {
      accessToken: encrypt(accessToken),
      tokenExpiry: new Date(Date.now() + expiresIn * 1000),
    },
  });
  return accessToken;
}

// EKP A-14: a document's original bytes. From S3 when KMS keeps a copy,
// otherwise straight from the source (no-copy mode), held in memory only.
async function getDocumentBytes(doc, s3Key = doc.filePath) {
  // A-15/A-17: a page's or article's text is extracted at sync time; there is no file.
  if (TEXT_CONTENT_TYPES.has(doc.contentType))
    return Buffer.from(doc.content || "", "utf8");
  if (s3Key) {
    const object = await s3.send(
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: s3Key }),
    );
    return streamToBuffer(object.Body);
  }
  if (
    doc.sourceProvider === "sharepoint" &&
    doc.externalUrl &&
    doc.externalId &&
    doc.orgId
  ) {
    const integration = await prisma.orgIntegration.findUnique({
      where: { orgId_provider: { orgId: doc.orgId, provider: "sharepoint" } },
    });
    if (!integration)
      throw new Error(
        "SharePoint integration not found for a no-copy document",
      );
    const accessToken = await ensureFreshAppOnlyToken(integration);
    const driveId = await resolveDriveId(doc, {
      scopeConfig: integration.scopeConfig,
      accessToken,
    });
    if (!driveId)
      throw new Error(
        `Couldn't tell which connected SharePoint site ${doc.externalUrl} belongs to`,
      );
    return downloadDriveItemContent({
      accessToken,
      driveId,
      itemId: doc.externalId,
    });
  }
  throw new Error(
    `Document ${doc.id} has no stored file and no source to read it from`,
  );
}

// E11.6: a document's original as a stream (S3 Body or SharePoint response
// body), for files that must not be held in memory, with its size in bytes
// when the source tells it (0 when not), so the disk is checked first.
async function openDocumentStream(doc, s3Key = doc.filePath) {
  if (s3Key) {
    const object = await s3.send(
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: s3Key }),
    );
    return { body: object.Body, bytes: Number(object.ContentLength) || 0 };
  }
  if (
    doc.sourceProvider === "sharepoint" &&
    doc.externalUrl &&
    doc.externalId &&
    doc.orgId
  ) {
    const integration = await prisma.orgIntegration.findUnique({
      where: { orgId_provider: { orgId: doc.orgId, provider: "sharepoint" } },
    });
    if (!integration)
      throw new Error(
        "SharePoint integration not found for a no-copy document",
      );
    const accessToken = await ensureFreshAppOnlyToken(integration);
    const driveId = await resolveDriveId(doc, {
      scopeConfig: integration.scopeConfig,
      accessToken,
    });
    if (!driveId)
      throw new Error(
        `Couldn't tell which connected SharePoint site ${doc.externalUrl} belongs to`,
      );
    const res = await fetchDriveItemContent({
      accessToken,
      driveId,
      itemId: doc.externalId,
    });
    return {
      body: res.body,
      bytes: Number(res.headers?.get?.("content-length")) || 0,
    };
  }
  throw new Error(
    `Document ${doc.id} has no stored file and no source to read it from`,
  );
}

// E11.6 (E-6): a recording (video or audio). It is streamed to a temp file
// and probed with ffprobe for its length; memory stays flat whatever its
// size. A recording has no text of its own: what was said comes from its
// transcript (E11.5), and transcription when there is none (E-M3).
async function processRecording(doc, s3Key, filename) {
  const docId = doc.id;
  console.log(`🎬 RECORDING: ${docId} ${filename}`);
  await prisma.document.update({
    where: { id: docId },
    data: { status: "extracting" },
  });
  // E-10: new or changed content: KMS's own transcript of the old content no longer applies.
  await dropGeneratedTranscript(prisma, docId);
  const memory = watchMemory();
  const endTotal = startTimer("RECORDING", { docId });
  let probe;
  let bytes = 0;
  try {
    ({ bytes, probe } = await withTempDir(async (dir) => {
      const path = joinPath(
        dir,
        `source${fileExtension(filename) || ".media"}`,
      );
      const { body, bytes: size } = await openDocumentStream(doc, s3Key);
      const written = await streamToFile(body, path, { bytes: size });
      return { bytes: written, probe: await probeMedia(path) };
    }));
  } catch (err) {
    const { startMb, peakMb } = memory.stop();
    if (
      err instanceof MediaToolsUnavailable ||
      err instanceof NotEnoughDiskSpace
    ) {
      // The recording is still playable; its length is filled in by a repair once ffmpeg is installed or space is freed.
      console.warn(`⚠️ ${err.message}; ${filename} is kept without its length`);
      await prisma.document.update({
        where: { id: docId },
        data: { status: "ready" },
      });
      return;
    }
    if (/^ffprobe couldn't read/.test(err.message)) {
      // Retrying can't help: stop with a status the document cards explain.
      console.warn(
        `⚠️ ${filename}: ${err.message} (memory ${startMb}→${peakMb} MB)`,
      );
      await prisma.document.update({
        where: { id: docId },
        data: { status: "unreadable_file" },
      });
      return;
    }
    throw err;
  }
  const { startMb, peakMb } = memory.stop();
  console.log(
    `🎬 ${filename}: ${(bytes / 1048576).toFixed(1)} MB streamed to disk, ${probe.durationSeconds ?? "?"} s, ` +
      `${probe.hasVideo ? "video" : "audio"}; worker memory ${startMb} MB → peak ${peakMb} MB`,
  );
  await prisma.document.update({
    where: { id: docId },
    data: { durationSeconds: probe.durationSeconds, status: "ready" },
  });
  // E13.3: a frame for the card (stored videos; SharePoint shows its own for no-copy files).
  if (probe.hasVideo && (s3Key || doc.filePath)) await queueThumbnail(docId);
  await linkTranscripts(docId); // E11.5: the transcripts next to it
  const transcripts = await prisma.document.count({
    where: { transcriptOfId: docId, deletedAt: null },
  });
  console.log(
    transcripts
      ? `📝 ${filename}: uses its transcript (${transcripts}), no transcription call`
      : `📝 ${filename}: no transcript next to it yet; it can be linked on the document page`,
  );
  // E-10: none: transcribe it (after a wait, in case one arrives), if the org allows it.
  if (!transcripts) {
    await mediaJobs
      .maybeAutoTranscribe({
        id: docId,
        orgId: doc.orgId,
        filename,
        sourceProvider: doc.sourceProvider,
      })
      .catch((err) =>
        console.error(
          `⚠️ Couldn't queue the transcription of ${filename}:`,
          err.message,
        ),
      );
  }
  endTotal();
}

// E-8: re-check a document's automatic transcript links (src/lib/transcriptLinking.js).
// Non-fatal: a missing link can be set by hand on the document page.
const LINK_REASONS = {
  ambiguous: "more than one recording fits",
  length_differs: "its length doesn't match the recording's",
  length_unknown: "the recording's length isn't known yet",
  uploaded_apart: `uploaded more than ${UPLOAD_WINDOW_DAYS} days apart from the recording`,
  no_recording: "no recording with its name next to it",
  not_a_transcript: "the file isn't a transcript",
};

async function linkTranscripts(docId) {
  try {
    const changes = await refreshAutoLinks(prisma, docId);
    for (const { transcriptId, recordingId, reason } of changes) {
      console.log(
        recordingId
          ? `🔗 Transcript ${transcriptId} linked to recording ${recordingId}: the recording uses it, no transcription call`
          : `🔗 Transcript ${transcriptId} not linked (${LINK_REASONS[reason] || reason}); it can be linked on the document page`,
      );
    }
    // E-10/E-11: the recordings whose transcript changed (and one this transcript was attached to at upload).
    const self = await prisma.document.findUnique({
      where: { id: docId },
      select: { transcriptOfId: true },
    });
    await mediaJobs.afterLinkChange([
      ...changes.flatMap((c) => [c.recordingId, c.previousRecordingId]),
      self?.transcriptOfId,
    ]);
  } catch (err) {
    console.error(
      `⚠️ Couldn't check the transcript links of ${docId}:`,
      err.message,
    );
  }
}

// Pulls one changed file into the existing pipeline exactly as a manual
// upload would (same S3 + Document + SQS "chunk" entrypoint), with
// sourceProvider/externalId/externalModifiedAt set.
//
// FR-4 (Task 7-D) — source-level dedup: a file already ingested from this
// (sourceProvider, externalId) is skipped entirely if its content hasn't
// actually changed (compared on Graph's lastModifiedDateTime), and updated
// in place — not re-created as a duplicate row — if it has. Returns
// { skipped } so the caller can report an accurate filesFound count.
//
// EKP A-9: with an aclResolver, the file's SharePoint permissions are read
// (before anything is stored, so a file whose permissions can't be read is
// never ingested) and saved as DocumentAcl rows in the same write as the
// document. An unchanged file only has its permissions re-read when Graph
// flags a sharing change or they were never read. Without a resolver (no
// certificate configured) documents keep department-only access.
async function syncOneFile({
  change,
  integration,
  site,
  connectedByUserId,
  accessToken,
  aclResolver,
  siteDriveId,
}) {
  const orgId = integration.orgId;
  const driveId = change.driveId || siteDriveId;
  const readAcl = () =>
    aclResolver.itemAcl({
      driveId,
      itemId: change.externalId,
      siteUrl: site.siteUrl,
    });
  const sourceFields = { externalUrl: change.webUrl || undefined };

  const existing = await prisma.document.findFirst({
    where: {
      orgId,
      sourceProvider: "sharepoint",
      externalId: change.externalId,
    },
    select: {
      id: true,
      filePath: true,
      externalModifiedAt: true,
      aclSyncedAt: true,
      externalUrl: true,
      status: true,
    },
  });
  // A-24: a file skipped as too large is indexed once the limit is raised
  // above its size. E-6: recordings are streamed, so the limit doesn't apply.
  const isRecording = isMediaFile(change.name);
  const overLimit =
    !isRecording && exceedsSizeLimit(change.size, integration.scopeConfig);
  const nowFits = existing?.status === TOO_LARGE && !overLimit;
  if (
    !nowFits &&
    existing?.externalModifiedAt &&
    existing.externalModifiedAt.getTime() ===
      new Date(change.modifiedAt).getTime()
  ) {
    const refreshAcl =
      Boolean(aclResolver) &&
      (change.permissionsChanged || !existing.aclSyncedAt);
    const fillSource =
      Boolean(change.webUrl) && change.webUrl !== existing.externalUrl;
    if (refreshAcl || fillSource) {
      await prisma.document.update({
        where: { id: existing.id },
        data: {
          ...sourceFields,
          ...(refreshAcl ? aclWriteData(await readAcl()) : {}),
        },
      });
    }
    return { skipped: true, aclRefreshed: refreshAcl, docId: existing.id };
  }

  const aclRows = aclResolver ? await readAcl() : null;

  // A-24: above the size limit (an 8 GB video), only the name, permissions
  // and link are kept. The file is never downloaded or indexed.
  if (overLimit) {
    return recordTooLargeFile({
      change,
      existing,
      integration,
      site,
      connectedByUserId,
      aclRows,
      sourceFields,
    });
  }

  // A-14: no-copy mode. Nothing goes to S3 and no storage is charged; the
  // chunk job reads the file from SharePoint. A copy kept from before the
  // switch is removed.
  if (!sharePointSettings(integration.scopeConfig).storeOriginals && driveId) {
    const subscription = await prisma.subscription.findUnique({
      where: { orgId },
    });
    if (
      !subscription ||
      !["active", "trialing"].includes(subscription.status)
    ) {
      throw new Error("No active subscription for org");
    }
    const freedBytes = await removeStoredCopy(
      existing?.filePath,
      change.name,
      existing?.id,
    );
    const data = {
      filePath: null,
      status: "queued",
      externalModifiedAt: new Date(change.modifiedAt),
      contentUpdatedAt: new Date(change.modifiedAt),
      ...sourceFields,
    };
    const [doc] = await prisma.$transaction([
      existing
        ? prisma.document.update({
            where: { id: existing.id },
            data: { ...data, ...(aclRows ? aclWriteData(aclRows) : {}) },
          })
        : prisma.document.create({
            data: {
              ...data,
              ...newDocumentFields(
                change,
                integration,
                site,
                connectedByUserId,
                await siteOwnerId(integration, site, connectedByUserId),
              ),
              ...(aclRows ? aclWriteData(aclRows, { create: true }) : {}),
            },
          }),
      prisma.user.update({
        where: { id: connectedByUserId },
        data: { storageUsedBytes: { decrement: freedBytes } },
      }),
    ]);
    await enqueueChunk({
      doc,
      s3Key: null,
      filename: change.name,
      connectedByUserId,
      orgId,
    });
    return { skipped: false, docId: doc.id };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: connectedByUserId },
  });
  if (!dbUser) throw new Error("Connecting user no longer exists");

  const orgSubscription = await prisma.subscription.findUnique({
    where: { orgId },
    include: { plan: true },
  });
  if (
    !orgSubscription?.plan ||
    !["active", "trialing"].includes(orgSubscription.status)
  ) {
    throw new Error("No active subscription for org");
  }
  const planLimitBytes =
    BigInt(orgSubscription.plan.storageLimitGb) * 1024n * 1024n * 1024n;

  const s3Key = `uploads/${connectedByUserId}/org/${orgId}/sharepoint/${change.externalId}/${change.name}`;

  // Re-syncing a changed file overwrites the same deterministic S3 key —
  // account for the storage *delta* (new size minus old), not the full new
  // size again, or a repeatedly-edited SharePoint file would inflate a
  // user's usage forever.
  let oldSizeBytes = 0n;
  if (existing) {
    try {
      const head = await s3.send(
        new HeadObjectCommand({ Bucket: S3_BUCKET, Key: s3Key }),
      );
      oldSizeBytes = BigInt(head.ContentLength || 0);
    } catch {
      oldSizeBytes = 0n; // nothing there to subtract (shouldn't normally happen)
    }
  }
  const storageDelta = BigInt(change.size || 0) - oldSizeBytes;
  const projectedUsage = BigInt(dbUser.storageUsedBytes) + storageDelta;
  if (projectedUsage > planLimitBytes) {
    throw new Error("Storage limit exceeded");
  }

  // E11.6: streamed from SharePoint to S3 in parts, never held in memory
  // (a recording can be several GB).
  if (driveId) {
    const res = await fetchDriveItemContent({
      accessToken,
      driveId,
      itemId: change.externalId,
    });
    await new Upload({
      client: s3,
      params: {
        Bucket: S3_BUCKET,
        Key: s3Key,
        Body: toNodeReadable(res.body),
        ContentType: playableContentType(change.name),
      },
      queueSize: 2,
      partSize: 16 * 1024 * 1024,
    }).done();
  } else {
    const connector = getConnector("sharepoint", {
      accessToken,
      siteId: site.siteId,
    });
    const buffer = await connector.downloadFile(change.externalId);
    await s3.send(
      new PutObjectCommand({ Bucket: S3_BUCKET, Key: s3Key, Body: buffer }),
    );
  }

  const [doc] = await prisma.$transaction([
    existing
      ? prisma.document.update({
          where: { id: existing.id },
          data: {
            filePath: s3Key,
            status: "queued",
            externalModifiedAt: new Date(change.modifiedAt),
            contentUpdatedAt: new Date(change.modifiedAt),
            ...sourceFields,
            ...(aclRows ? aclWriteData(aclRows) : {}),
          },
        })
      : prisma.document.create({
          data: {
            filePath: s3Key,
            status: "queued",
            externalModifiedAt: new Date(change.modifiedAt),
            contentUpdatedAt: new Date(change.modifiedAt),
            ...sourceFields,
            ...(aclRows ? aclWriteData(aclRows, { create: true }) : {}),
            ...newDocumentFields(
              change,
              integration,
              site,
              connectedByUserId,
              await siteOwnerId(integration, site, connectedByUserId),
            ),
          },
        }),
    prisma.user.update({
      where: { id: connectedByUserId },
      data: { storageUsedBytes: { increment: storageDelta } },
    }),
  ]);

  await enqueueChunk({
    doc,
    s3Key,
    filename: change.name,
    connectedByUserId,
    orgId,
  });
  return { skipped: false, docId: doc.id };
}

// Deletes a document's stored copy from S3, and its rendered slides (a copy
// too). Returns the bytes freed (0 if there was none or it couldn't be removed).
async function removeStoredCopy(filePath, name, docId = null) {
  if (docId && isSlideDeck(name)) await deleteSlidePreview(docId);
  if (docId) await deleteThumbnail(docId); // E13.3: made from the stored copy
  if (!filePath) return 0n;
  try {
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: S3_BUCKET, Key: filePath }),
    );
    await s3.send(
      new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: filePath }),
    );
    return BigInt(head.ContentLength || 0);
  } catch (err) {
    console.error(
      `⚠️ Couldn't remove the stored copy of ${name}:`,
      err.message,
    );
    return 0n;
  }
}

// EKP A-23: read the tags of a site's files synced before tags were kept
// (every synced file of the site's document library not read this run).
// A site's URL can prefix another connected site's (the root site and
// /sites/Engineering): files under a more specific site are that site's.
async function backfillSourceTags({
  orgId,
  site,
  allSites = [],
  driveId,
  tagReader,
  skip,
}) {
  const stats = { checked: 0, tagged: 0, failed: 0 };
  if (!site.siteUrl) return stats;
  const prefixOf = (url) => `${String(url).replace(/\/$/, "")}/`.toLowerCase();
  const prefix = prefixOf(site.siteUrl);
  const deeper = allSites
    .map((s) => s.siteUrl && prefixOf(s.siteUrl))
    .filter((p) => p && p !== prefix && p.startsWith(prefix));
  const docs = await prisma.document.findMany({
    where: {
      orgId,
      sourceProvider: "sharepoint",
      contentType: { not: "page" },
      externalId: { not: null },
      externalUrl: { startsWith: prefix, mode: "insensitive" },
    },
    select: { id: true, externalId: true, externalUrl: true },
  });
  for (const doc of docs) {
    if (skip.has(doc.id)) continue;
    const url = doc.externalUrl.toLowerCase();
    if (deeper.some((p) => url.startsWith(p))) continue;
    stats.checked++;
    try {
      const count = await tagReader.sync({
        documentId: doc.id,
        driveId,
        itemId: doc.externalId,
      });
      if (count) stats.tagged++;
    } catch (err) {
      stats.failed++;
      console.error(
        `⚠️ Couldn't read the SharePoint tags of document ${doc.id}:`,
        err.message,
      );
    }
  }
  return stats;
}

// EKP A-24: a file above the size limit: name, permissions and link only.
async function recordTooLargeFile({
  change,
  existing,
  integration,
  site,
  connectedByUserId,
  aclRows,
  sourceFields,
}) {
  const subscription = await prisma.subscription.findUnique({
    where: { orgId: integration.orgId },
  });
  if (!subscription || !["active", "trialing"].includes(subscription.status)) {
    throw new Error("No active subscription for org");
  }
  const freedBytes = await removeStoredCopy(
    existing?.filePath,
    change.name,
    existing?.id,
  );
  const written = await prisma.$transaction(
    tooLargeFileWrites(prisma, {
      existing,
      modifiedAt: change.modifiedAt,
      sourceFields,
      aclRows,
      createFields: existing
        ? null
        : newDocumentFields(
            change,
            integration,
            site,
            connectedByUserId,
            await siteOwnerId(integration, site, connectedByUserId),
          ),
      connectedByUserId,
      freedBytes,
    }),
  );
  console.log(
    `📦 "${change.name}" is ${Math.round(Number(change.size) / 1048576)} MB, above the size limit: link and permissions only`,
  );
  const docId =
    existing?.id ??
    written.find((row) => row?.externalId === change.externalId)?.id ??
    null;
  return { skipped: false, tooLarge: true, docId };
}

const MIN_PAGE_TEXT = 50; // same floor processChunkJob uses for files

// EKP A-15: one changed page of one of a site's page libraries. Same rules
// as syncOneFile: permissions are read before anything is stored, and an
// unchanged page only has its ACL re-read when sharing changed or was never
// read. The page's text goes into Document.content (no file is stored):
// from the canvas for a modern page (`modernPage`), otherwise from the
// classic wiki/publishing fields.
async function syncOnePage({
  item,
  modernPage,
  library,
  site,
  integration,
  connectedByUserId,
  accessToken,
  aclResolver,
}) {
  const orgId = integration.orgId;
  const modifiedAt = new Date(item.lastModifiedDateTime);
  const readAcl = () =>
    aclResolver.itemAcl({
      driveId: library.driveId,
      itemId: item.id,
      siteUrl: site.siteUrl,
    });

  const existing = await prisma.document.findFirst({
    where: { orgId, sourceProvider: "sharepoint", externalId: item.id },
    select: { id: true, externalModifiedAt: true, aclSyncedAt: true },
  });
  if (existing?.externalModifiedAt?.getTime() === modifiedAt.getTime()) {
    const refreshAcl =
      Boolean(aclResolver) &&
      (item["@microsoft.graph.sharedChanged"] === true ||
        !existing.aclSyncedAt);
    if (refreshAcl)
      await prisma.document.update({
        where: { id: existing.id },
        data: aclWriteData(await readAcl()),
      });
    return { skipped: true, aclRefreshed: refreshAcl };
  }

  const subscription = await prisma.subscription.findUnique({
    where: { orgId },
  });
  if (!subscription || !["active", "trialing"].includes(subscription.status)) {
    throw new Error("No active subscription for org");
  }

  let content;
  let title;
  if (modernPage) {
    content = pageToText(
      await getSitePage({
        accessToken,
        siteId: site.siteId,
        pageId: modernPage.id,
      }),
    );
    title = modernPage.title;
  } else {
    const fields = await getDriveItemFields({
      accessToken,
      driveId: library.driveId,
      itemId: item.id,
    });
    if (!fields) return { skipped: true };
    content = classicPageText(fields);
    title = fields.Title;
  }
  title = title || item.name.replace(/\.aspx$/i, "");
  // Pages with (almost) no text, like an empty site home page, aren't
  // worth a document.
  if (content.length < MIN_PAGE_TEXT && !existing) return { skipped: true };
  const aclRows = aclResolver ? await readAcl() : null;

  const data = {
    filename: title,
    content,
    contentType: "page",
    filePath: null,
    status: "queued",
    externalModifiedAt: modifiedAt,
    contentUpdatedAt: modifiedAt,
    externalUrl: modernPage?.webUrl || item.webUrl || null,
  };
  const doc = existing
    ? await prisma.document.update({
        where: { id: existing.id },
        data: { ...data, ...(aclRows ? aclWriteData(aclRows) : {}) },
      })
    : await prisma.document.create({
        data: {
          ...newDocumentFields(
            { name: title, externalId: item.id },
            integration,
            site,
            connectedByUserId,
            await siteOwnerId(integration, site, connectedByUserId),
          ),
          ...data,
          ...(aclRows ? aclWriteData(aclRows, { create: true }) : {}),
        },
      });
  await enqueueChunk({
    doc,
    s3Key: null,
    filename: title,
    connectedByUserId,
    orgId,
  });
  return { skipped: false };
}

// EKP A-15: sync a site's pages from every page library (Site Pages, wiki
// page libraries, publishing Pages libraries), each with its own cursor.
// Returns stats plus the libraries (with new cursors) to store on the site.
async function syncSitePages({
  site,
  integration,
  connectedByUserId,
  accessToken,
  aclResolver,
}) {
  const result = {
    found: 0,
    failed: 0,
    aclRefreshed: 0,
    pageLibraries: pageLibrariesOf(site),
  };
  // Look the libraries up again each run (one may have been added); keep known cursors.
  const known = new Map(result.pageLibraries.map((l) => [l.driveId, l]));
  const libraries = await findPageLibraries({
    accessToken,
    site,
    tenantId: integration.scopeConfig?.tenantId,
  });
  result.pageLibraries = libraries.map((l) => ({
    ...l,
    cursor: known.get(l.driveId)?.cursor ?? null,
  }));

  let modernByName = null; // listed once per site, only if a library has changes
  for (const library of result.pageLibraries) {
    const { items, deltaLink } = await getDriveDelta({
      accessToken,
      driveId: library.driveId,
      cursor: library.cursor,
      sharingChanges: true,
    });
    const changed = items.filter((item) => isPageItem(item) && !item.deleted);
    if (changed.length && library.template === WIKI_LIBRARY && !modernByName) {
      modernByName = new Map(
        (await listSitePages({ accessToken, siteId: site.siteId })).map((p) => [
          p.name.toLowerCase(),
          p,
        ]),
      );
    }
    for (const item of changed) {
      try {
        const modernPage =
          library.template === WIKI_LIBRARY
            ? modernByName.get(item.name.toLowerCase())
            : null;
        const r = await syncOnePage({
          item,
          modernPage,
          library,
          site,
          integration,
          connectedByUserId,
          accessToken,
          aclResolver,
        });
        if (!r.skipped) result.found++;
        if (r.aclRefreshed) result.aclRefreshed++;
      } catch (err) {
        console.error(`❌ Failed to sync page "${item.name}":`, err.message);
        result.failed++;
      }
    }
    library.cursor = deltaLink;
  }
  return result;
}

// B-10: owner of new documents from a site: the site department's default
// owner, else the connecting admin (src/lib/governance/defaultOwner.js).
function siteOwnerId(integration, site, connectedByUserId) {
  return defaultOwnerId(prisma, {
    orgId: integration.orgId,
    departmentId: site.departmentId,
    uploaderId: connectedByUserId,
    sourceProvider: "sharepoint",
  });
}

// Fields of a newly synced SharePoint document.
function newDocumentFields(
  change,
  integration,
  site,
  connectedByUserId,
  ownerId = connectedByUserId,
) {
  return {
    filename: change.name,
    visibility: "private",
    scope: "repository",
    // FR-5/FR-6: a newly-synced file isn't canonical yet — it sits out
    // of the regular repository/search (existing `lifecycle: "draft"`
    // filtering already excludes drafts by default) until a super
    // admin confirms it via the Needs-Review queue (7-E/7-F), which
    // transitions it to "published". Only new rows start this way —
    // an update to an already-published document (re-sync of an
    // edited file) intentionally leaves lifecycle alone, so a minor
    // content edit doesn't force a previously-approved doc back
    // through review.
    lifecycle: "draft",
    sourceProvider: "sharepoint",
    externalId: change.externalId,
    organization: { connect: { id: integration.orgId } },
    department: { connect: { id: site.departmentId } },
    user: { connect: { id: connectedByUserId } },
    owner: { connect: { id: ownerId } },
  };
}

// Hands a synced document to the regular pipeline (same "chunk" entrypoint
// as a manual upload). s3Key is null in no-copy mode (A-14).
async function enqueueChunk({
  doc,
  s3Key,
  filename,
  connectedByUserId,
  orgId,
}) {
  if (doc.lifecycle === "published")
    await emitDocumentEvent(doc, "source updated", connectedByUserId);
  await sqs.send(
    new SendMessageCommand({
      QueueUrl: QUEUE_URL,
      MessageBody: JSON.stringify({
        type: "chunk",
        docId: doc.id,
        s3Key,
        filename,
        projectId: null,
        userId: connectedByUserId,
        orgId,
        visibility: "private",
        regenerate: false,
      }),
    }),
  );
}

async function processSharePointSyncJob(job) {
  const { integrationId, syncRunId } = job;
  console.log(
    `🔷 SHAREPOINT SYNC JOB: integration=${integrationId} run=${syncRunId}`,
  );

  const integration = await prisma.orgIntegration.findUnique({
    where: { id: integrationId },
  });
  if (!integration)
    throw new Error(`OrgIntegration ${integrationId} not found`);

  const connectedByUserId = integration.scopeConfig?.connectedByUserId;
  let filesFound = 0;
  let filesFailed = 0;
  let aclRefreshed = 0;
  let filesTooLarge = 0; // A-24: counted in filesFound too (they still need review)
  const skipped = []; // E11.4 / A-24: [{ name, reason }], files this run didn't index
  let runError = null;
  let scopeConfig = integration.scopeConfig;

  try {
    if (!connectedByUserId)
      throw new Error("scopeConfig.connectedByUserId is missing");

    const accessToken = await ensureFreshAppOnlyToken(integration);
    const sites = scopeConfig.sites || [];
    const aclResolver = createAclResolver({
      graphToken: accessToken,
      tenantId: scopeConfig.tenantId,
    });
    if (!aclResolver)
      console.warn(
        "⚠️ SharePoint certificate not configured: per-file permissions aren't captured",
      );
    const rawTagReader = createSourceTagReader(prisma, { accessToken }); // A-23
    // C-8: SharePoint columns mapped to KMS metadata fields (Taxonomy page).
    // With no mapping, raw tags are stored exactly as before.
    const tagReader = createTaxonomyAwareSourceTagReader({
      reader: rawTagReader,
      db: prisma,
      orgId: integration.orgId,
      fieldBySourceName: await getFieldMap(prisma, integration.orgId),
    });

    for (const site of sites) {
      const connector = getConnector("sharepoint", {
        accessToken,
        siteId: site.siteId,
      });
      let siteDriveId = null;
      try {
        siteDriveId = await connector.getDriveId();
      } catch (err) {
        console.error(
          `❌ Couldn't read the document library of site ${site.siteId}:`,
          err.message,
        );
      }
      let changes = [];
      // E-6: recordings and transcripts were skipped before E-M2 (unsupported,
      // or above the A-24 limit). The change feed only lists changed files,
      // so each site is listed in full once to pick them up.
      const startCursor = site.mediaListedAt ? site.lastSyncCursor : null;
      let cursor = startCursor;
      try {
        ({ changes, cursor } = await connector.listChanges(startCursor));
      } catch (err) {
        console.error(
          `❌ Delta query failed for site ${site.siteId}:`,
          err.message,
        );
        filesFailed++;
        continue; // keep going with the next site rather than aborting the whole run
      }

      // A-11: site-group membership changes aren't reported by delta. When
      // the site's groups changed since the last sync (or were never seen,
      // which backfills ACLs of files synced earlier), re-read every file's
      // permissions after this run's changes are in.
      let aclFingerprint = site.aclFingerprint ?? null;
      let refreshWholeSite = false;
      if (aclResolver) {
        try {
          const fingerprint = await siteGroupFingerprint(
            aclResolver,
            site.siteUrl,
          );
          refreshWholeSite = fingerprint !== site.aclFingerprint;
          aclFingerprint = fingerprint;
        } catch (err) {
          console.error(
            `❌ Couldn't read the site groups of ${site.siteUrl}:`,
            err.message,
          );
        }
      }

      const taggedDocIds = new Set(); // A-23: documents whose tags this run already read
      let tagsFailed = 0;
      for (const change of changes) {
        if (change.deleted) {
          // D-8: a source deletion is authoritative; unauthenticated HEAD cannot
          // determine whether an authenticated SharePoint item still exists.
          const doc = await prisma.document.findFirst({
            where: {
              orgId: integration.orgId,
              sourceProvider: "sharepoint",
              externalId: change.externalId,
            },
            select: { id: true, externalUrl: true },
          });
          if (doc?.externalUrl) {
            const now = new Date();
            const hash = urlHash(doc.externalUrl);
            await prisma.documentLink.upsert({
              where: {
                documentId_urlHash: { documentId: doc.id, urlHash: hash },
              },
              create: {
                documentId: doc.id,
                url: doc.externalUrl,
                urlHash: hash,
                status: "broken",
                httpStatus: 404,
                checkedAt: now,
                firstBrokenAt: now,
              },
              update: {
                status: "broken",
                httpStatus: 404,
                checkedAt: now,
                firstBrokenAt: now,
              },
            });
          }
          continue;
        }
        // E11.4: a format KMS can't read is never downloaded; it's listed with the reason.
        const format = checkFileFormat(change.name);
        if (!format.ok) {
          skipped.push({
            name: change.name,
            reason: format.reason,
            webUrl: change.webUrl || null,
          });
          continue;
        }
        try {
          const result = await syncOneFile({
            change,
            integration,
            site,
            connectedByUserId,
            accessToken,
            aclResolver,
            siteDriveId,
          });
          if (!result.skipped) filesFound++;
          if (result.tooLarge) {
            filesTooLarge++;
            skipped.push({
              name: change.name,
              reason:
                "Above the size limit: only its name, link and permissions are kept.",
              webUrl: change.webUrl || null,
            });
          }
          if (result.aclRefreshed) aclRefreshed++;
          // A-23: the file's managed-metadata values (non-fatal: the file itself is in).
          if (!result.skipped && result.docId) {
            try {
              await tagReader.sync({
                documentId: result.docId,
                driveId: change.driveId || siteDriveId,
                itemId: change.externalId,
              });
              taggedDocIds.add(result.docId);
            } catch (err) {
              tagsFailed++;
              console.error(
                `⚠️ Couldn't read the SharePoint tags of "${change.name}":`,
                err.message,
              );
            }
          }
        } catch (err) {
          console.error(
            `❌ Failed to sync file "${change.name}" (${change.externalId}):`,
            err.message,
          );
          filesFailed++;
        }
      }

      // A-23: files synced before tags were kept are unchanged, so delta won't
      // bring them back. Read their tags once per site.
      let sourceTagsReadAt = site.sourceTagsReadAt ?? null;
      if (!sourceTagsReadAt && siteDriveId) {
        try {
          const backfill = await backfillSourceTags({
            orgId: integration.orgId,
            site,
            allSites: sites,
            driveId: siteDriveId,
            tagReader,
            skip: taggedDocIds,
          });
          console.log(
            `🏷️ SharePoint tags backfilled for ${site.siteUrl}:`,
            backfill,
          );
          if (!backfill.failed && !tagsFailed)
            sourceTagsReadAt = new Date().toISOString();
        } catch (err) {
          console.error(
            `⚠️ SharePoint tag backfill failed for ${site.siteUrl} (retried next sync):`,
            err.message,
          );
        }
      }

      // Persist this site's cursor as soon as it's done — a later site
      // failing shouldn't force this one to be re-walked from scratch. Must
      // map over the accumulating scopeConfig.sites, not the outer `sites`
      // snapshot — otherwise each site's update clobbers the previous
      // site's freshly-persisted cursor with its stale pre-loop value.
      // A-15: the site's pages, when the integration includes them.
      let pageLibraries = pageLibrariesOf(site);
      if (sharePointSettings(scopeConfig).syncPages) {
        try {
          const pages = await syncSitePages({
            site,
            integration,
            connectedByUserId,
            accessToken,
            aclResolver,
          });
          filesFound += pages.found;
          filesFailed += pages.failed;
          aclRefreshed += pages.aclRefreshed;
          pageLibraries = pages.pageLibraries;
        } catch (err) {
          console.error(
            `❌ Page sync failed for site ${site.siteUrl}:`,
            err.message,
          );
          filesFailed++;
        }
      }

      if (refreshWholeSite) {
        try {
          const stats = await refreshSiteAcls(prisma, {
            orgId: integration.orgId,
            site: { ...site, pageLibraries },
            accessToken,
            resolver: aclResolver,
          });
          aclRefreshed += stats.updated;
          if (stats.failed) aclFingerprint = site.aclFingerprint ?? null; // retry next sync
          console.log(
            `🔐 Site permissions re-read for ${site.siteUrl}:`,
            stats,
          );
        } catch (err) {
          aclFingerprint = site.aclFingerprint ?? null;
          console.error(
            `❌ Site permission refresh failed for ${site.siteUrl}:`,
            err.message,
          );
        }
      }

      scopeConfig = {
        ...scopeConfig,
        sites: scopeConfig.sites.map((s) =>
          s.siteId === site.siteId
            ? {
                ...s,
                lastSyncCursor: cursor,
                mediaListedAt: s.mediaListedAt || new Date().toISOString(),
                aclFingerprint,
                sourceTagsReadAt,
                driveId: siteDriveId || s.driveId || null,
                pageLibraries,
                pagesDriveId: undefined, // replaced by pageLibraries
                pagesCursor: undefined,
              }
            : s,
        ),
      };
      await prisma.orgIntegration.update({
        where: { id: integrationId },
        data: { scopeConfig },
      });
    }
  } catch (err) {
    runError = err.message;
    console.error("❌ SharePoint sync run failed:", err);
  }

  await prisma.orgIntegration.update({
    where: { id: integrationId },
    data: { lastSyncAt: new Date() },
  });
  await prisma.syncRun.update({
    where: { id: syncRunId },
    data: {
      status: runError ? "failed" : "completed",
      finishedAt: new Date(),
      filesFound,
      filesFailed,
      filesSkipped: skipped.length,
      error: runError,
    },
  });
  await recordSkippedFiles({ orgId: integration.orgId, syncRunId, skipped });

  console.log(
    `✅ SharePoint sync complete: run=${syncRunId} found=${filesFound} failed=${filesFailed} skipped=${skipped.length} aclRefreshed=${aclRefreshed} tooLarge=${filesTooLarge}`,
  );

  await sendDigest({
    orgId: integration.orgId,
    source: "SharePoint",
    filesFound,
  });
}

// E11.4 / A-24: the files a sync run didn't index, with the reason, in one
// audit entry per run (the sync history shows them). Non-fatal.
const MAX_SKIPPED_LISTED = 500;
async function recordSkippedFiles({ orgId, syncRunId, skipped }) {
  if (!skipped.length) return;
  try {
    await prisma.auditLog.create({
      data: {
        orgId,
        action: AUDIT_EVENTS.SYNC_FILES_SKIPPED,
        entityType: "SyncRun",
        entityId: syncRunId,
        metadata: {
          count: skipped.length,
          files: skipped.slice(0, MAX_SKIPPED_LISTED),
        },
      },
    });
  } catch (err) {
    console.error(
      "⚠️ Couldn't record the skipped files of the sync run:",
      err.message,
    );
  }
}

// FR-7 — one digest email per sync run (not one per file), only when
// there's actually something new to review. Non-fatal: an email hiccup
// shouldn't retroactively fail a sync that otherwise succeeded.
async function sendDigest({ orgId, source, filesFound }) {
  if (filesFound === 0) return;
  try {
    const [org, superAdmins] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: orgId },
        select: { name: true },
      }),
      prisma.organizationMember.findMany({
        where: { orgId, role: "super_admin" },
        select: { user: { select: { email: true } } },
      }),
    ]);
    const recipients = superAdmins.map((m) => m.user.email).filter(Boolean);
    if (recipients.length > 0) {
      await sendSyncDigestEmail({
        to: recipients,
        orgName: org?.name || "your organization",
        source,
        filesFound,
        needsReviewUrl: `${process.env.NEXT_PUBLIC_APP_URL}/org/${orgId}/needs-review`,
      });
      console.log(`📧 Sync digest sent to ${recipients.length} super admin(s)`);
    }
  } catch (err) {
    console.error(
      "⚠️ Failed to send sync digest email (non-fatal):",
      err.message,
    );
  }
}

// EKP A-17: ServiceNow Knowledge Base sync (Sync Now or the servicenow.sync job).
async function processServiceNowSyncJob(job) {
  const { integrationId, syncRunId } = job;
  console.log(
    `🟢 SERVICENOW SYNC JOB: integration=${integrationId} run=${syncRunId}`,
  );

  const integration = await prisma.orgIntegration.findUnique({
    where: { id: integrationId },
  });
  if (!integration)
    throw new Error(`OrgIntegration ${integrationId} not found`);

  let stats = { found: 0, failed: 0, retired: 0 };
  let runError = null;
  try {
    stats = await syncServiceNow(prisma, { integration, enqueueChunk });
  } catch (err) {
    runError = err.message;
    console.error("❌ ServiceNow sync run failed:", err);
  }

  await prisma.orgIntegration.update({
    where: { id: integrationId },
    data: { lastSyncAt: new Date() },
  });
  await prisma.syncRun.update({
    where: { id: syncRunId },
    data: {
      status: runError ? "failed" : "completed",
      finishedAt: new Date(),
      filesFound: stats.found,
      filesFailed: stats.failed,
      error: runError,
    },
  });
  console.log(
    `✅ ServiceNow sync complete: run=${syncRunId} found=${stats.found} failed=${stats.failed} retired=${stats.retired}`,
  );
  await sendDigest({
    orgId: integration.orgId,
    source: "ServiceNow",
    filesFound: stats.found,
  });
}

// Repair (document page: Regenerate, or a chat on a half-processed
// document). Checks what the pipeline left behind *now* and runs the first
// missing stage; that stage queues the next one exactly as in normal
// processing (chunk → embed → summarize → cluster → ready), so everything
// after it is redone too. With nothing missing it regenerates the summary
// when asked to (the old Regenerate behaviour), else just settles the status.
async function processRepairJob(job) {
  const doc = await prisma.document.findUnique({ where: { id: job.docId } });
  if (!doc) return;
  const state = await pipelineState(prisma, doc);
  const stage = firstMissingStage(doc, state);
  console.log(
    `🛠️ REPAIR JOB: ${doc.id} — ${stage ? `missing ${STAGE_LABELS[stage] || stage}` : "nothing missing"}`,
    state,
  );

  if (isSlideDeck(doc.filename) && doc.filePath)
    await queueSlidePreview(doc.id); // and its thumbnail
  else if (doc.filePath && !doc.thumbnailPath && thumbnailKind(doc.filename))
    await queueThumbnail(doc.id);

  const base = {
    docId: doc.id,
    filename: doc.filename,
    projectId: doc.projectId,
    userId: doc.userId,
    orgId: doc.orgId,
  };
  // E-6: a recording needs its length; what was said lives in its transcript,
  // or in KMS's own (E-10), which then goes through the stages below.
  if (isMediaFile(doc.filename) && doc.durationSeconds == null) {
    return processChunkJob({
      ...base,
      s3Key: doc.filePath,
      visibility: doc.visibility,
    });
  }
  if (stage === "chunk")
    return processChunkJob({
      ...base,
      s3Key: doc.filePath,
      visibility: doc.visibility,
    });
  if (stage === "embed") return processEmbeddingJob(base);
  if (stage === "summarize")
    return processSummarizationJob({ ...base, regenerate: false });
  if (stage === "cluster") return processJob({ type: "cluster", ...base });
  if (stage === "unrepairable") {
    console.warn(
      `⚠️ Can't repair ${doc.id}: no text and no file or source to read it from`,
    );
    await prisma.document.update({
      where: { id: doc.id },
      data: { status: "error" },
    });
    return;
  }
  if (job.regenerateSummary)
    return processSummarizationJob({ ...base, regenerate: true });
  await prisma.document.update({
    where: { id: doc.id },
    data: { status: "ready" },
  });
}

// Slide previews: a stored PowerPoint rendered to PDF (src/lib/slidePreview.js),
// so the document page shows slides as designed. Never retried: a deck that
// can't be rendered falls back to the text view.
async function queueSlidePreview(docId) {
  try {
    await sqs.send(
      new SendMessageCommand({
        QueueUrl: QUEUE_URL,
        MessageBody: JSON.stringify({ type: "slide_preview", docId }),
      }),
    );
  } catch (err) {
    console.error(
      `⚠️ Couldn't queue the slide preview for ${docId}:`,
      err.message,
    );
  }
}

async function deleteSlidePreview(docId) {
  try {
    await s3.send(
      new DeleteObjectCommand({
        Bucket: S3_BUCKET,
        Key: slidePreviewKey(docId),
      }),
    );
  } catch (err) {
    console.error(
      `⚠️ Couldn't remove the old slide preview of ${docId}:`,
      err.message,
    );
  }
}

async function processSlidePreviewJob(job) {
  const doc = await prisma.document.findUnique({
    where: { id: job.docId },
    select: { id: true, filename: true, filePath: true, thumbnailPath: true },
  });
  if (!doc?.filePath || !isSlideDeck(doc.filename)) return;
  const Key = slidePreviewKey(doc.id);
  if (!job.force) {
    const exists = await s3
      .send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key }))
      .then(
        () => true,
        () => false,
      );
    if (exists) {
      if (!doc.thumbnailPath) await queueThumbnail(doc.id);
      return;
    }
  }
  try {
    const end = startTimer("SLIDE PREVIEW", { docId: doc.id });
    const deck = await s3.send(
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: doc.filePath }),
    );
    const pdf = await renderPptxToPdf(await streamToBuffer(deck.Body));
    await s3.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key,
        Body: pdf,
        ContentType: "application/pdf",
      }),
    );
    end();
    console.log(`🖼️ Slide preview stored for ${doc.id} (${pdf.length} bytes)`);
  } catch (err) {
    if (err instanceof SlideRenderUnavailable)
      console.warn(`⚠️ Slide previews are off on this worker: ${err.message}`);
    else console.error(`⚠️ Slide preview failed for ${doc.id}:`, err.message);
  }
  // E13.3: the card shows the first slide (or, unrendered, the deck's own preview).
  await queueThumbnail(doc.id);
}

// E13.3 (E-15): card thumbnails (src/lib/thumbnails.js, worker/thumbnails.js)
// for stored files. Never retried: without one the card shows its icon.
async function queueThumbnail(docId) {
  try {
    await sqs.send(
      new SendMessageCommand({
        QueueUrl: QUEUE_URL,
        MessageBody: JSON.stringify({ type: "thumbnail", docId }),
      }),
    );
  } catch (err) {
    console.error(`⚠️ Couldn't queue the thumbnail for ${docId}:`, err.message);
  }
}

async function deleteThumbnail(docId) {
  try {
    await s3.send(
      new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: thumbnailKey(docId) }),
    );
    await prisma.document.updateMany({
      where: { id: docId, thumbnailPath: { not: null } },
      data: { thumbnailPath: null },
    });
  } catch (err) {
    console.error(`⚠️ Couldn't remove the thumbnail of ${docId}:`, err.message);
  }
}

async function readS3(Key) {
  const object = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key }),
  );
  return streamToBuffer(object.Body);
}

async function processThumbnailJob(job) {
  const doc = await prisma.document.findUnique({
    where: { id: job.docId },
    select: { id: true, filename: true, filePath: true, deletedAt: true },
  });
  const kind = thumbnailKind(doc?.filename);
  if (!doc?.filePath || doc.deletedAt || !kind) return;
  const end = startTimer("THUMBNAIL", { docId: doc.id, kind });
  try {
    let jpeg = null;
    if (kind === "image")
      jpeg = await imageThumbnail(await readS3(doc.filePath));
    else if (kind === "pdf")
      jpeg = await pdfThumbnail(await readS3(doc.filePath));
    else if (kind === "slides") {
      const slides = await readS3(slidePreviewKey(doc.id)).catch(() => null);
      if (slides) {
        jpeg = await pdfThumbnail(slides).catch((err) => {
          console.warn(
            `⚠️ Couldn't draw the first slide of ${doc.id}: ${err.message}`,
          );
          return null;
        });
      }
      if (!jpeg) jpeg = await embeddedPptxThumbnail(await readS3(doc.filePath));
    } else if (kind === "video") {
      // ffmpeg reads the one frame over HTTP (range requests): no download of the recording.
      const url = await getSignedUrl(
        s3,
        new GetObjectCommand({ Bucket: S3_BUCKET, Key: doc.filePath }),
        { expiresIn: 900 },
      );
      jpeg = await videoThumbnail(url);
    }
    if (!jpeg) {
      console.log(
        `🖼️ No thumbnail for ${doc.id} (${doc.filename}): nothing to draw it from`,
      );
      return;
    }
    const Key = thumbnailKey(doc.id);
    await s3.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key,
        Body: jpeg,
        ContentType: "image/jpeg",
      }),
    );
    await prisma.document.update({
      where: { id: doc.id },
      data: { thumbnailPath: Key },
    });
    console.log(
      `🖼️ Thumbnail stored for ${doc.id} (${kind}, ${jpeg.length} bytes)`,
    );
  } catch (err) {
    if (err instanceof ThumbnailToolUnavailable)
      console.warn(
        `⚠️ Thumbnails for ${kind} files are off on this worker: ${err.message}`,
      );
    else console.error(`⚠️ Thumbnail failed for ${doc.id}:`, err.message);
  } finally {
    end();
  }
}

async function processJob(job) {
  if (job.type === "chunk") return processChunkJob(job);
  if (job.type === "embed") return processEmbeddingJob(job);
  if (job.type === "summarize") return processSummarizationJob(job);
  if (job.type === "repair") return processRepairJob(job);
  if (job.type === "slide_preview") return processSlidePreviewJob(job);
  if (job.type === "thumbnail") return processThumbnailJob(job);
  if (job.type === "transcribe") return mediaJobs.processTranscribeJob(job);
  if (job.type === "segment") return mediaJobs.processSegmentJob(job);
  if (job.type === "cluster") {
    const topicOf = async () =>
      (
        await prisma.topicDocument.findUnique({
          where: { documentId: job.docId },
          select: { topicId: true },
        })
      )?.topicId ?? null;
    const topicBefore = await topicOf();
    const result = await processClusterJobWorker(
      job.docId,
      job.projectId,
      job.recluster ?? false,
    );
    try {
      await processKnowledgeContext(job.docId);
    } catch (error) {
      console.error("Knowledge context job failed", error);
    }
    // Compare after the Knowledge Context step, which assigns the repository
    // topic. Only a newly assigned topic is a "new match"; re-clustering into the
    // same topic (repair, re-processing) must not re-notify followers.
    const topicAfter = await topicOf();
    if (topicAfter && topicAfter !== topicBefore)
      await emitDocumentEvent({ id: job.docId }, "match", job.userId, {
        addedTopicId: topicAfter,
      });
    return result;
  }
  if (job.type === "sharepoint_sync") return processSharePointSyncJob(job);
  if (job.type === "servicenow_sync") return processServiceNowSyncJob(job);
  // A scheduled job was turned on, rescheduled or "Run now" was clicked.
  if (job.type === "scheduler_wake") return scheduler.wake();

  throw new Error("Unknown job type: " + job.type);
}

async function mainLoop() {
  console.log("Worker started. Waiting for jobs...");
  // E11.6: temp folders of a worker killed mid-download (pm2 restart, OOM, reboot).
  const stale = await removeStaleTempDirs();
  if (stale.length)
    console.log(
      `🧹 Removed ${stale.length} temp folder(s) left by an earlier worker: ${stale.join(", ")}`,
    );

  while (true) {
    let res;
    try {
      res = await sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: QUEUE_URL,
          MaxNumberOfMessages: 1,
          WaitTimeSeconds: 20,
          VisibilityTimeout: 600,
        }),
      );
    } catch (err) {
      console.error("SQS receive failed; retrying after 5 seconds:", err);
      await new Promise((resolve) => setTimeout(resolve, 5000));
      continue;
    }

    if (!res.Messages || res.Messages.length === 0) continue;

    const msg = res.Messages[0];
    let body;

    try {
      body = JSON.parse(msg.Body);

      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Invalid SQS job payload");
      }

      // Long jobs (a 3-hour recording's transcription) outlast the 10-minute
      // visibility timeout: keep the message hidden while the job runs, so
      // no other worker picks it up again.
      const heartbeat = setInterval(
        () => {
          sqs
            .send(
              new ChangeMessageVisibilityCommand({
                QueueUrl: QUEUE_URL,
                ReceiptHandle: msg.ReceiptHandle,
                VisibilityTimeout: 600,
              }),
            )
            .catch((err) =>
              console.error(
                "Couldn't extend the job's visibility:",
                err.message,
              ),
            );
        },
        4 * 60 * 1000,
      );
      try {
        await processJob(body);
      } catch (err) {
        // The queue has no dead-letter queue: a job for a document that no
        // longer exists (purged, or removed mid-processing) would be retried
        // until the message expires. Drop it instead.
        if (
          body.docId &&
          !(await prisma.document
            .findUnique({ where: { id: body.docId }, select: { id: true } })
            .catch(() => ({ id: body.docId })))
        ) {
          console.warn(
            `Dropping ${body.type} job: document ${body.docId} no longer exists`,
          );
          await sqs
            .send(
              new DeleteMessageCommand({
                QueueUrl: QUEUE_URL,
                ReceiptHandle: msg.ReceiptHandle,
              }),
            )
            .catch(() => {});
          continue;
        }
        console.error("Worker job failed (SQS will retry):", err);
        // Only mark an in-flight document as failed. Never regress a ready,
        // completed, or otherwise advanced document due to a late retry.
        if (
          ["embed", "summarize", "repair"].includes(body.type) &&
          body.docId
        ) {
          try {
            // A repair runs whichever stage was missing, so any in-flight status can be its own.
            const allowedStatuses =
              body.type === "embed"
                ? ["chunked", "embedding"]
                : body.type === "summarize"
                  ? ["embedded", "summarizing"]
                  : [
                      "queued",
                      "chunked",
                      "embedding",
                      "embedded",
                      "summarizing",
                      "clustering",
                    ];
            await prisma.document.updateMany({
              where: { id: body.docId, status: { in: allowedStatuses } },
              data: { status: "error" },
            });
          } catch (statusError) {
            console.error(
              "Failed to persist worker error status:",
              statusError,
            );
          }
        }
        continue;
      } finally {
        clearInterval(heartbeat);
      }

      // A failed SQS acknowledgment is not a failed processing job.
      // Do not overwrite a successfully processed document's status.
      await sqs.send(
        new DeleteMessageCommand({
          QueueUrl: QUEUE_URL,
          ReceiptHandle: msg.ReceiptHandle,
        }),
      );
    } catch (err) {
      console.error("SQS message parse/acknowledgment error:", err);
    }
  }
}

// F3 scheduled jobs: handlers enqueue SQS work for the loop above, and the
// app wakes the scheduler through the queue ("scheduler_wake").
const scheduler = startScheduler(prisma, {
  enqueue: (body) =>
    sqs.send(
      new SendMessageCommand({
        QueueUrl: QUEUE_URL,
        MessageBody: JSON.stringify(body),
      }),
    ),
});

mainLoop();
