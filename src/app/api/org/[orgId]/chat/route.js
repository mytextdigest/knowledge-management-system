import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { search, completeSearchEvent } from "@/lib/search/searchService";
import { expandQuery } from "@/lib/queryExpansion";
import { extractQuestionEntities } from "@/lib/entityExtraction";
import { getRecentMemory, recordMemoryTopics } from "@/lib/orgMemberMemory";
import { getOrgOpenAIKey } from "@/utils/key_helper";
import { generateSignedUrl } from "@/lib/s3SignedUrl";
import { classifyWorkflowRequest, formatWorkflowInstruction, getWorkflowSteps } from "@/lib/workflowAssistance";
import { searchAccessWhere, getUserPrincipals } from "@/lib/access/documentAccess";
import { isDecisionQuestion, getDecisionEvidence, formatDecisionContext, DECISION_INSTRUCTION } from "@/lib/decisionIntelligence";
import { isLessonQuestion, getLessonEvidence, formatLessonContext, LESSON_INSTRUCTION } from "@/lib/lessonsIntelligence";
import { sourcePreviewUrl } from "@/lib/documentSource";
import { slideOf, slideCitation } from "@/lib/slideCitations";
import { timeOf, timeCitation } from "@/lib/transcripts";
import { linkedRecordings } from "@/lib/recordingCitations";
import { isDocumentListingQuestion } from "@/lib/keywordSearch";
import { LISTING_INSTRUCTION, buildListing, sourceLabel, ACCESS_NOTE, needsAccessNote } from "@/lib/documentListing";
import { explainAnswer, rephraseSuggestions } from "@/lib/answers/explain";


const SYSTEM_PROMPT = `
You are an expert assistant that answers questions using only the
organization's knowledge repository context provided below.

Do NOT invent factual information that is not supported by the context.
If the context answers only part of the question, answer that part and say
plainly which parts you could not find. Only if nothing in the context
answers the question, say:
"I cannot answer that based on the organization's knowledge repository."
Each document in the context is labelled with its kind and source, e.g.
"(SharePoint page)", "(SharePoint file)" or "(uploaded file)"; use that
when the user asks about pages, files or where something comes from.
Text from a PowerPoint slide starts with "[slide N]"; when you use it, say
which slide it is on (e.g. "slide 7 of Outage Review.pptx").
Lines of a meeting transcript start with the time they were said, e.g.
"[12:34] Jane Smith: …"; when you use one, say when and by whom (e.g. "at
12:34 in Weekly sync.mp4, Jane Smith said …"), naming the recording when
the document is the transcript of one. Lines without a name (a transcript
KMS made) don't say who spoke: don't guess.

Response format:
- For direct factual questions, answer concisely in a short paragraph or a couple of sentences. Do not force structure onto a simple answer.
- For broader or exploratory questions about a topic, project, or department, structure the answer with markdown headings for whichever of these sections are relevant (skip ones that don't apply): ## Overview, ## Objectives, ## Documents, ## Teams, ## Timeline, ## Related Knowledge.
- When context spans multiple projects or departments, explicitly compare and synthesize the sources. Identify agreements, differences, dependencies, and unresolved gaps without blending unsupported claims together.
- Use markdown (headings, bullet lists, bold) where it improves readability.
`.trim();

function normalizeScope(scope) {
  return ["personal", "department", "organization"].includes(scope)
    ? scope
    : "organization";
}


function shouldDiversifyAcrossProjects(question, scope) {
  if (scope !== "organization") return false;
  const normalized = String(question || "").toLowerCase();
  const crossProjectSignals = [
    /\bacross\b/,
    /\bcompare\b/,
    /\bcombined?\b/,
    /\borganization[- ]wide\b/,
    /\ball projects?\b/,
    /\bmultiple projects?\b/,
    /\bdepartments?\b/,
    /\bportfolio\b/,
    /\bshared knowledge\b/,
    /\bdependencies\b/,
    /\bcommon themes?\b/,
  ];
  return crossProjectSignals.some((pattern) => pattern.test(normalized));
}

async function generateTitle(openai, question) {
  try {
    const res = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "Generate a short, descriptive conversation title (max 6 words, no surrounding quotes, no trailing punctuation) summarizing the topic of this question. Respond with only the title.",
        },
        { role: "user", content: question },
      ],
      temperature: 0.3,
      max_tokens: 20,
    });
    const title = res?.choices?.[0]?.message?.content?.trim().replace(/^["']|["']$/g, "");
    return title || null;
  } catch {
    return null;
  }
}

export async function GET(req, { params }) {
  const session = await getServerSession();
  if (!session?.user?.email)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!role) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [conversations, lastMessages] = await Promise.all([
    prisma.orgConversation.findMany({
      where: { orgId, userId: user.id },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    }),
    prisma.orgMessage.groupBy({
      by: ["conversationId"],
      where: { conversation: { orgId, userId: user.id } },
      _max: { createdAt: true },
    }),
  ]);
  const lastAt = new Map(lastMessages.map((m) => [m.conversationId, m._max.createdAt]));

  // Most recently used first.
  return NextResponse.json({
    conversations: conversations
      .map((c) => ({
        id: c.id,
        createdAt: c.createdAt,
        lastMessageAt: lastAt.get(c.id) || c.createdAt,
        title: c.title,
        preview: c.title || c.messages[0]?.content?.slice(0, 80) || "New conversation",
      }))
      .sort((a, b) => b.lastMessageAt - a.lastMessageAt),
  });
}

export async function POST(req, { params }) {
  // E29.2 time-to-answer is measured from here to the first answer token.
  const requestStartedAt = Date.now();
  const session = await getServerSession();
  if (!session?.user?.email)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orgId } = await params;
  const body = await req.json().catch(() => ({}));
  const question = body.question?.trim();
  const scope = normalizeScope(body.scope);
  const departmentId = body.departmentId || null;
  let conversationId = body.conversationId || null;

  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!role) {
    // Authenticated user, but not a member of this org — log the denied
    // attempt so the audit trail can surface access-denied probing, not
    // just successfully-answered queries. Best-effort: a logging failure
    // (e.g. bad orgId) must not prevent the 403 from being returned.
    await prisma.chatAuditLog
      .create({
        data: {
          orgId,
          userId: user.id,
          question: question || "",
          citedDocIds: [],
          outcome: "denied",
        },
      })
      .catch(() => {});
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!question) {
    return NextResponse.json({ error: "Question is required" }, { status: 400 });
  }

  const apiKey = await getOrgOpenAIKey(orgId);
  if (!apiKey) {
    return NextResponse.json({ error: "ORG_OPENAI_KEY_MISSING" }, { status: 400 });
  }

  let isNewConversation = false;
  let activeTopic = null;
  let activeDocumentId = null;
  let activeWorkflowDocumentId = null;
  let activeWorkflowStep = null;

  if (conversationId) {
    const conv = await prisma.orgConversation.findFirst({
      where: { id: conversationId, orgId, userId: user.id },
    });
    if (!conv) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    activeTopic = conv.activeTopic;
    activeDocumentId = conv.activeDocumentId;
    activeWorkflowDocumentId = conv.activeWorkflowDocumentId;
    activeWorkflowStep = conv.activeWorkflowStep;
  } else {
    const conv = await prisma.orgConversation.create({
      data: { orgId, userId: user.id },
    });
    conversationId = conv.id;
    isNewConversation = true;
  }

  const userMsg = await prisma.orgMessage.create({
    data: { conversationId, role: "user", content: question },
  });

  const openai = new OpenAI({ apiKey });

  // FR-P2-2 (query-time): entities named in the question itself, used below
  // as both extra retrieval signal and prompt context.
  const questionEntities = await extractQuestionEntities(openai, question);

  // FR-P2-5: recent topics this user has discussed in *other* conversations
  // (OrgMemberMemory is scoped by orgId+userId, not conversationId) — the
  // cross-conversation counterpart to activeTopic/activeDocumentId below.
  const recentMemory = await getRecentMemory(orgId, user.id);
  const memoryTopics = recentMemory
    .map((m) => m.topic)
    .filter((topic) => topic !== activeTopic);

  let sessionContextNote = "";
  if (activeDocumentId) {
    const activeDoc = await prisma.document.findUnique({
      where: { id: activeDocumentId, orgId, deletedAt: null },
      select: { filename: true },
    });
    if (activeDoc) {
      sessionContextNote = `The user was previously focused on the document "${activeDoc.filename}". `;
    }
  } else if (activeTopic) {
    sessionContextNote = `The user was previously discussing: "${activeTopic}". `;
  }
  if (questionEntities.length > 0) {
    sessionContextNote += `Entities mentioned in this question: ${questionEntities.map((e) => `${e.name} (${e.type})`).join(", ")}. `;
  }
  if (memoryTopics.length > 0) {
    sessionContextNote += `The user has previously asked about these topics in other conversations: ${memoryTopics.join(", ")}. `;
  }
  const retrievalQuery = sessionContextNote
    ? `${sessionContextNote}Current question: ${question}`
    : question;

  const expandedQueries = await expandQuery(openai, retrievalQuery);

  const embRes = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: expandedQueries,
  });
  const queryEmbeddings = embRes.data.map((item) => item.embedding);

  // Entity names + recalled memory topics widen the keyword-search leg of
  // retrieval (RBAC stays enforced in orgKeywordSearch's SQL WHERE, same as
  // every other query in `queries`) — they don't get their own embeddings,
  // just ride along as extra keyword candidates.
  const extraKeywordQueries = [...new Set([...questionEntities.map((e) => e.name), ...memoryTopics])].filter(
    (q) => !expandedQueries.includes(q)
  );

  const requestedDiversify = shouldDiversifyAcrossProjects(question, scope);
  const workflowRequest = classifyWorkflowRequest(question, Boolean(activeWorkflowDocumentId));
  let workflowInstruction = "";
  let nextWorkflowDocumentId = activeWorkflowDocumentId;
  let nextWorkflowStep = activeWorkflowStep;
  let chunks = [];

  // FR-P3-2: decision-oriented questions get past `Decision` rows as grounding
  // evidence, same RBAC-scoped-retrieval pattern as the chunk search below.
  const decisionEvidence = isDecisionQuestion(question)
    ? await getDecisionEvidence({
        question,
        orgId,
        userId: user.id,
        isSuperAdmin: isSuperAdmin(role),
        scope,
        departmentId,
      })
    : [];
  const decisionContext = formatDecisionContext(decisionEvidence);

  // Rank 11 FR-4: lessons-oriented questions get past `Lesson` rows (status
  // 'published' only) as grounding evidence, same RBAC-scoped pattern as the
  // decision evidence above — independent detection so a question can match
  // both (e.g. "should we do X again, what did we learn last time").
  const lessonEvidence = isLessonQuestion(question)
    ? await getLessonEvidence({
        question,
        orgId,
        userId: user.id,
        isSuperAdmin: isSuperAdmin(role),
      })
    : [];
  const lessonContext = formatLessonContext(lessonEvidence);

  if (activeWorkflowDocumentId && workflowRequest.action !== "none") {
    const workflowDocument = await prisma.document.findFirst({
      where: {
        id: activeWorkflowDocumentId,
        orgId,
        ...searchAccessWhere({
          userId: user.id,
          orgId,
          isSuperAdmin: isSuperAdmin(role),
          principals: await getUserPrincipals(prisma, user.id, { orgId }),
        }),
      },
      select: { id: true, filename: true, filePath: true, summary: true, content: true },
    });
    const steps = getWorkflowSteps(workflowDocument?.summary);

    if (workflowRequest.action === "stop") {
      workflowInstruction = "Acknowledge that the guided workflow has stopped. Do not provide another step unless the user asks to restart it.";
      nextWorkflowDocumentId = null;
      nextWorkflowStep = null;
    } else if (workflowDocument && steps.length >= 3) {
      let stepIndex = Number.isInteger(activeWorkflowStep) ? activeWorkflowStep : 0;
      if (workflowRequest.action === "next") stepIndex = Math.min(stepIndex + 1, steps.length - 1);
      if (workflowRequest.action === "previous") stepIndex = Math.max(stepIndex - 1, 0);
      if (workflowRequest.action === "restart") stepIndex = 0;
      nextWorkflowStep = stepIndex;
      workflowInstruction = formatWorkflowInstruction({
        filename: workflowDocument.filename || "workflow document",
        steps,
        stepIndex,
      });
      chunks = [{
        id: `workflow:${workflowDocument.id}:${stepIndex}`,
        document_id: workflowDocument.id,
        filename: workflowDocument.filename,
        filePath: workflowDocument.filePath,
        text: steps[stepIndex],
        distance: 0,
        keywordScore: 1,
        hybridScore: 1,
      }];
    } else {
      nextWorkflowDocumentId = null;
      nextWorkflowStep = null;
    }
  }

  let searchEventId = null;
  if (chunks.length === 0 && workflowRequest.action !== "stop") {
    const { results: retrievedChunks, searchEventId: loggedEventId } = await search({
        kind: "chat",
        query: question,
      queries: [...expandedQueries, ...extraKeywordQueries],
      embeddings: queryEmbeddings,
      userId: user.id,
      orgId,
      limit: 8,
      scope,
      departmentId,
      isSuperAdmin: isSuperAdmin(role),
      diversify: requestedDiversify,
      feedbackQuestion: question,
      exactTermQuestion: question,
    });
    chunks = retrievedChunks;
    searchEventId = loggedEventId;

    if (workflowRequest.action === "start") {
      const candidateIds = [...new Set(chunks.map((chunk) => chunk.document_id).filter(Boolean))];
      const candidates = await prisma.document.findMany({
        where: { id: { in: candidateIds }, orgId, lifecycle: "published" },
        select: { id: true, filename: true, summary: true },
      });
      const byId = new Map(candidates.map((document) => [document.id, document]));
      for (const chunk of chunks) {
        const document = byId.get(chunk.document_id);
        const steps = getWorkflowSteps(document?.summary);
        if (document && steps.length >= 3) {
          nextWorkflowDocumentId = document.id;
          nextWorkflowStep = 0;
          workflowInstruction = formatWorkflowInstruction({
            filename: document.filename || "workflow document",
            steps,
            stepIndex: 0,
          });
          break;
        }
      }
    }
  }

  // "Which documents mention …" / "Which SharePoint pages do we have?":
  // lookups over accessible documents, and those documents as citations
  // (at most 12 cited documents in all).
  let keywordMatches = "";
  let listingMissed = false;
  if (isDocumentListingQuestion(question) && workflowRequest.action === "none") {
    const listing = await buildListing(question, {
      userId: user.id,
      orgId,
      isSuperAdmin: isSuperAdmin(role),
      scope,
      departmentId,
    });
    keywordMatches = listing.block;
    listingMissed = listing.missed;
    const cited = new Set(chunks.map((c) => c.document_id));
    for (const row of listing.rows) {
      if (cited.size >= 12) break;
      if (cited.has(row.document_id)) continue;
      cited.add(row.document_id);
      chunks.push({ ...row, listing: true }); // E10: a literal listing match
    }
  }

  // Reflects what actually happened, not just the keyword-based request above
  // — hybridOrgSearch can also diversify on its own when the retrieved
  // context is naturally multi-source, even without a keyword match here.
  const crossProjectSynthesis =
    scope === "organization" &&
    new Set(chunks.map((c) => c.projectId || c.departmentId || c.document_id)).size >= 2;

  const grouped = chunks.reduce((acc, c) => {
    const key = c.document_id;
    acc[key] = acc[key] || {
      documentId: c.document_id,
      filename: c.filename,
      filePath: c.filePath,
      externalUrl: c.externalUrl || null,
      sourceProvider: c.sourceProvider || null,
      contentType: c.contentType || "file",
      label: sourceLabel(c),
      mayBeOutdated: Boolean(c.mayBeOutdated), // B-19: flagged by the stale-content scan
      department: c.department_name,
      project: c.project_name,
      texts: [],
      slides: new Set(), // E11.1: slide numbers of the cited chunks
      times: [], // E11.5: start times of the cited transcript chunks
      recording: null,
    };
    const slide = slideOf(c);
    if (slide) acc[key].slides.add(slide);
    const time = timeOf(c);
    if (time) acc[key].times.push(time.start);
    acc[key].texts.push(`${slide ? `[slide ${slide}] ` : ""}${String(c.text || "").slice(0, 600).replace(/\n+/g, " ")}`);
    return acc;
  }, {});

  // E11.5: a linked transcript is cited as its recording, at the cited time.
  const recordings = await linkedRecordings(
    Object.values(grouped).filter((g) => g.times.length).map((g) => g.documentId),
    { userId: user.id, role }
  );
  for (const g of Object.values(grouped)) g.recording = recordings.get(g.documentId) || null;

  const groupedDocIds = Object.keys(grouped);
  let nextActiveTopic = activeTopic;
  let nextActiveDocumentId = activeDocumentId;
  if (groupedDocIds.length === 1) {
    nextActiveTopic = null;
    nextActiveDocumentId = groupedDocIds[0];
  } else if (groupedDocIds.length > 1) {
    nextActiveTopic = question.slice(0, 200);
    nextActiveDocumentId = null;
  }

  const documentSources = await Promise.all(
    Object.values(grouped).map(async (g) => ({
      documentId: g.documentId,
      filename: g.filename,
      department: g.department || null,
      project: g.project || null,
      preview: g.texts.join(" ").slice(0, 900),
      url: g.filePath
        ? await generateSignedUrl(g.filePath).catch(() => null)
        : g.externalUrl && g.sourceProvider === "sharepoint" && g.contentType !== "page"
        ? sourcePreviewUrl(g.documentId) // A-14 no-copy: KMS checks access, then streams it
        : null,
      externalUrl: g.externalUrl,
      sourceProvider: g.sourceProvider,
      label: g.label,
      mayBeOutdated: g.mayBeOutdated,
      ...slideCitation(g.documentId, g.slides),
      ...timeCitation(g.documentId, g.times, g.recording),
    }))
  );

  // FR-P3-2: surface decision evidence as its own citation type so the UI can
  // visually distinguish "grounded in a tracked Decision" from a regular
  // document citation, instead of it only being readable in the prose.
  const decisionSources = decisionEvidence.map((d) => ({
    type: "decision",
    documentId: d.documentId,
    filename: d.filename,
    department: d.departmentName || null,
    project: d.projectName || null,
    statement: d.statement,
    rationale: d.rationale || null,
  }));

  // Rank 11 FR-4: surface lesson evidence as its own citation type, same
  // reasoning as decisionSources above — a Lesson has no backing document, so
  // it can't reuse documentSources' shape (no filePath to sign a URL for).
  const lessonSources = lessonEvidence.map((l) => ({
    type: "lesson",
    lessonId: l.id,
    department: l.departmentName || null,
    project: l.projectName || null,
    topic: l.topic || null,
    whatHappened: l.whatHappened,
    whatWorked: l.whatWorked || null,
    whatDidntWork: l.whatDidntWork || null,
    recommendation: l.recommendation || null,
  }));

  const sources = [...decisionSources, ...lessonSources, ...documentSources];

  // E10.1–E10.2: confidence score and "Why this answer", from the same
  // F1-filtered chunks and citations the answer uses. No model call.
  const explanation = await explainAnswer({
    orgId,
    question,
    chunks,
    citations: Object.values(grouped).map((g) => {
      const cited = documentSources.find((s) => s.documentId === g.documentId) || {};
      return { ...cited, contentType: g.contentType };
    }),
  });
  const confidence = explanation.band;
  const confidenceScore = explanation.score;

  const contextBlocks = Object.values(grouped).map(
    (g) => `Document: ${g.filename}${g.recording ? ` (transcript of the recording ${g.recording.filename})` : ""}${g.label ? ` (${g.label})` : ""}${g.department ? ` (Department: ${g.department})` : ""}${g.project ? ` (Project: ${g.project})` : ""}\n${g.texts.map((t) => `- ${t}`).join("\n")}`
  );
  const context = [
    ...(keywordMatches ? [keywordMatches] : []),
    ...(decisionContext ? [decisionContext] : []),
    ...(lessonContext ? [lessonContext] : []),
    ...(contextBlocks.length > 0
      ? contextBlocks
      : ["No relevant organization documents were found for this question."]),
  ].join("\n\n");

  const prevMsgs = await prisma.orgMessage.findMany({
    where: { conversationId, createdAt: { lt: userMsg.createdAt } },
    orderBy: { createdAt: "desc" },
    take: 6,
  });
  prevMsgs.reverse();

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...prevMsgs.map((m) => ({ role: m.role, content: m.content })),
    {
      role: "user",
      content: `${sessionContextNote}${workflowInstruction ? `${workflowInstruction}\n\n` : ""}${decisionContext ? `${DECISION_INSTRUCTION}\n\n` : ""}${lessonContext ? `${LESSON_INSTRUCTION}\n\n` : ""}${keywordMatches ? `${LISTING_INSTRUCTION}\n\n` : ""}Question: ${question}\n\nContext:\n${context}`,
    },
  ];

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event, data) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      try {
        send("meta", { conversationId, sources, confidence, confidenceScore, explanation, crossProjectSynthesis, searchEventId });

        const titlePromise = isNewConversation ? generateTitle(openai, question) : null;
        // E10.3: a Low answer offers narrower questions to ask instead.
        const rephrasePromise =
          confidence === "low" ? rephraseSuggestions(openai, question, documentSources.map((s) => s.filename).filter(Boolean)) : null;

        const completionStream = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages,
          temperature: 0.3,
          max_tokens: 800,
          stream: true,
        });

        let answer = "";
        let firstTokenMs = null;
        for await (const chunk of completionStream) {
          const delta = chunk?.choices?.[0]?.delta?.content || "";
          if (delta) {
            if (firstTokenMs === null) firstTokenMs = Date.now() - requestStartedAt;
            answer += delta;
            send("token", { text: delta });
          }
        }
        // Added by KMS, not the model: the same sentence whenever something
        // wasn't found, never based on documents the user can't access.
        if (needsAccessNote(answer, { listingMissed })) {
          const note = `\n\n${ACCESS_NOTE}`;
          answer += note;
          send("token", { text: note });
        }

        if (rephrasePromise) {
          explanation.suggestions = await rephrasePromise;
          if (explanation.suggestions.length) send("suggestions", { suggestions: explanation.suggestions });
        }

        const assistantMessage = await prisma.orgMessage.create({
          data: { conversationId, role: "assistant", content: answer, sources, confidence, confidenceScore, explanation },
        });
        await completeSearchEvent(searchEventId, {
          firstTokenMs: firstTokenMs ?? Date.now() - requestStartedAt,
          answerShown: true,
          confidence,
          orgMessageId: assistantMessage.id,
        });

        await prisma.chatAuditLog.create({
          data: {
            orgId,
            userId: user.id,
            question,
            citedDocIds: [...new Set(sources.map((s) => s.documentId).filter(Boolean))],
            outcome: "answered",
          },
        });

        await prisma.orgConversation.update({
          where: { id: conversationId },
          data: {
            activeTopic: nextActiveTopic,
            activeDocumentId: nextActiveDocumentId,
            activeWorkflowDocumentId: nextWorkflowDocumentId,
            activeWorkflowStep: nextWorkflowStep,
          },
        });

        if (questionEntities.length > 0) {
          await prisma.entity.createMany({
            data: questionEntities.map((e) => ({ conversationId, name: e.name, type: e.type })),
          });
        }

        // FR-P2-5: remember the entities from this question for cross-conversation
        // recall on a future, different conversation.
        await recordMemoryTopics(orgId, user.id, questionEntities.map((e) => e.name));

        if (titlePromise) {
          const title = await titlePromise;
          if (title) {
            await prisma.orgConversation.update({
              where: { id: conversationId },
              data: { title },
            });
            send("title", { title });
          }
        }

        send("done", { messageId: assistantMessage.id });
      } catch (err) {
        send("error", { message: err?.message || "Something went wrong while generating a response." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
