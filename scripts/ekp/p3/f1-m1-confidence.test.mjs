// EKP Phase 3, F1-M1 (E10): confidence score, explanation, low-confidence next
// steps and feedback reasons. Pure fixtures, no database.
//   npm run ekp:p3:test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_CONFIDENCE_SETTINGS, FEEDBACK_REASONS, agreementScore, bandFor, buildExplanation, chunkMatch, chunkMatchedBy,
  computeConfidenceScore, confidenceSettings, isFeedbackReason, questionTerms, redactExplanation, validConfidenceSettings,
} from "../../../src/lib/answers/confidence.mjs";
import { reportKnowledgeGap, normalizeTopic, REPORT_WEIGHT } from "../../../src/lib/answers/knowledgeGap.mjs";
import { SETTINGS_REGISTRY, validateSetting } from "../../../src/lib/settings/registry.mjs";

const Q = "How often must grounding clusters be inspected?";
const vec = (doc, distance, extra = {}) => ({ document_id: doc, distance, keywordScore: 0, text: "", ...extra });
// A keyword hit: the passage has the question's words (search's own keyword rank isn't used).
const kw = (doc, extra = {}) => ({ document_id: doc, distance: 1, keywordScore: 12.5, text: "Grounding clusters are inspected often: every 6 months.", ...extra });
const read = (p) => readFileSync(p, "utf8");

// Fixtures, one per band (default weights 0.5 / 0.25 / 0.15 / 0.10). Semantic
// match = (similarity − 0.2) / 0.4: distance 0.44 → 0.9, 0.5 → 0.75, 0.55 → 0.625, 0.6 → 0.5, 0.72 → 0.2.
const HIGH = [vec("d1", 0.44), vec("d1", 0.5), vec("d2", 0.5), kw("d3")]; // best .9; 3 docs agree
const MEDIUM = [vec("d1", 0.55), vec("d2", 0.6)]; // best .625; 2 docs agree
const LOW = [vec("d1", 0.72), vec("d2", 0.75)]; // best .2; no document matches well

test("each band from a fixture, with the documented arithmetic", () => {
  const high = computeConfidenceScore({ question: Q, chunks: HIGH });
  assert.equal(high.score, 95); // 100 × (0.5 × 0.9 + 0.25 + 0.15 + 0.10)
  assert.equal(high.band, "high");
  assert.deepEqual(high.signals, { match: 0.9, agreement: 1, freshness: 1, noConflict: 1 });

  const medium = computeConfidenceScore({ question: Q, chunks: MEDIUM, outdatedIds: ["d2"] });
  assert.equal(medium.score, 66); // 100 × (0.5 × 0.625 + 0.175 + 0.075 + 0.10)
  assert.equal(medium.band, "medium");
  assert.equal(medium.signals.freshness, 0.5);

  const low = computeConfidenceScore({ question: Q, chunks: LOW });
  assert.equal(low.score, 35); // 100 × (0.5 × 0.2 + 0 + 0.15 + 0.10)
  assert.equal(low.band, "low");
  assert.equal(low.signals.agreement, 0);
});

test("band edges: High ≥ 75, Medium 50–74, Low < 50, and custom edges", () => {
  assert.equal(bandFor(75), "high");
  assert.equal(bandFor(74), "medium");
  assert.equal(bandFor(50), "medium");
  assert.equal(bandFor(49), "low");
  assert.equal(bandFor(null), "low");
  assert.equal(bandFor(70, { high: 70, medium: 40 }), "high");
  const settings = { weights: { ...DEFAULT_CONFIDENCE_SETTINGS.weights }, bands: { high: 96, medium: 60 } };
  assert.equal(computeConfidenceScore({ question: Q, chunks: HIGH, settings }).band, "medium");
});

test("no documents retrieved: no score, band stays low for E30", () => {
  assert.deepEqual(computeConfidenceScore({ question: Q, chunks: [] }), { score: null, band: "low", signals: null });
  const explanation = buildExplanation({ question: Q, chunks: [], documents: [] });
  assert.equal(explanation.score, null);
  assert.deepEqual(explanation.sources, []);
});

test("one precise source: the best passage decides the match, agreement keeps it from scoring higher", () => {
  // A single slide answers the question exactly; other slides of the deck don't dilute it.
  const deck = [vec("deck", 0.25), vec("deck", 0.61), vec("deck", 0.64), vec("other", 0.76)];
  const r = computeConfidenceScore({ question: Q, chunks: deck });
  assert.deepEqual(r.signals, { match: 1, agreement: 0.3, freshness: 1, noConflict: 1 });
  assert.equal(r.score, 83); // 100 × (0.5 + 0.075 + 0.15 + 0.10): the most a single source can get
  assert.equal(r.band, "high");
});

test("an answer citing only one chunk", () => {
  const r = computeConfidenceScore({ question: Q, chunks: [vec("d1", 0.5)] });
  assert.equal(r.signals.agreement, 0.3);
  assert.equal(r.score, 70); // 100 × (0.375 + 0.075 + 0.15 + 0.10)
  assert.equal(r.band, "medium");
});

test("a keyword-only answer: the question's words in the passage count as a strong match", () => {
  const terms = questionTerms(Q);
  assert.deepEqual(terms, ["ground", "cluste", "inspec"]); // "how often" says nothing about the topic
  assert.equal(chunkMatch(kw("d1"), terms), 0.85);
  assert.deepEqual(chunkMatchedBy(kw("d1"), terms), ["keyword"]);
  const r = computeConfidenceScore({ question: Q, chunks: [kw("d1")] });
  assert.equal(r.score, 75);
  assert.equal(r.band, "high");
  // Codes and numbers are distinctive words too.
  assert.ok(questionTerms("Which unit has serial TX-4471-B?").includes("tx-4471-b"));
  assert.equal(chunkMatch({ document_id: "d", distance: 1, text: "Nameplate: SERIAL NO. TX-4471-B" }, questionTerms("serial TX-4471-B")), 0.85);
});

test("regression: search's keyword rank alone doesn't make a match (calibration, 2026-12-09)", () => {
  // Keyword search ranks nearly every passage above 0 on common words; before
  // the fix every answer scored 93. Here the passage has none of the words.
  const noise = { document_id: "d1", distance: 1, keywordScore: 14.4, text: "A defining year for our team." };
  assert.equal(chunkMatch(noise, questionTerms(Q)), 0);
  assert.equal(computeConfidenceScore({ question: Q, chunks: [noise, { ...noise, document_id: "d2" }] }).band, "low");
  // A vague question has no distinctive words, so it is judged on meaning only.
  assert.deepEqual(questionTerms("tell me about the thing from last year"), []);
  assert.equal(computeConfidenceScore({ question: "tell me about the thing from last year", chunks: [vec("d1", 0.7), { ...noise, text: "last year" }] }).band, "low");
  // Half the words: a partial match (0.6 × coverage), not a strong one.
  assert.ok(Math.abs(chunkMatch({ document_id: "d", distance: 1, text: "grounding only" }, questionTerms(Q)) - 0.2) < 1e-9); // 1 of 3 words × 0.6
});

test("what matched: semantic, keyword, taxonomy term, graph", () => {
  const terms = questionTerms(Q);
  assert.deepEqual(chunkMatchedBy(vec("d", 0.5, { text: "grounding cluster inspection", ontologyBoost: 0.1 }), terms), ["semantic", "keyword", "term"]);
  const related = { document_id: "d", relationshipDerived: true, vectorScore: 0.8 };
  assert.deepEqual(chunkMatchedBy(related, terms), ["graph"]);
  assert.equal(chunkMatch(related, terms), 0.4); // a related document alone never makes an answer High
  assert.deepEqual(chunkMatchedBy(vec("d", 0.9), terms), []); // similarity 0.1: below the floor
});

test("a stale or superseded source lowers freshness; a conflict lowers the score", () => {
  const fresh = computeConfidenceScore({ question: Q, chunks: HIGH });
  const stale = computeConfidenceScore({ question: Q, chunks: HIGH, outdatedIds: ["d1"] });
  assert.equal(stale.signals.freshness, 0.67);
  assert.ok(stale.score < fresh.score);
  const conflicting = computeConfidenceScore({ question: Q, chunks: HIGH, conflicts: [{ documentIds: ["d1", "d2"] }] });
  assert.equal(conflicting.signals.noConflict, 0);
  assert.equal(conflicting.score, fresh.score - 10);
  // A conflict with a document that wasn't cited doesn't count.
  assert.equal(computeConfidenceScore({ question: Q, chunks: HIGH, conflicts: [{ documentIds: ["d1", "dX"] }] }).signals.noConflict, 1);
});

test("agreement mapping 1 → 0.3, 2 → 0.7, 3+ → 1.0", () => {
  assert.deepEqual([0, 1, 2, 3, 7].map(agreementScore), [0, 0.3, 0.7, 1, 1]);
});

test("explanation lists only the documents passed in (built after F1 filtering)", () => {
  // d3's chunk is in the list but the asker can't open d3, so it isn't a cited document.
  const documents = [
    { documentId: "d1", title: "Grounding inspections.pptx", sourceSystem: "sharepoint", location: "slide 7", link: "/document?id=d1&slide=7", lastUpdated: "2026-10-02", mayBeOutdated: true },
    { documentId: "d2", title: "Substation manual.pdf", sourceSystem: "manual" },
  ];
  const e = buildExplanation({
    question: Q,
    chunks: HIGH,
    documents,
    conflicts: [{ documentIds: ["d1", "d2"], summary: "Different intervals" }, { documentIds: ["d1", "d3"], summary: "secret" }],
  });
  assert.equal(e.method, "v1");
  assert.deepEqual(e.sources.map((s) => s.documentId).sort(), ["d1", "d2"]);
  assert.ok(!JSON.stringify(e).includes("d3"), "no trace of the inaccessible document");
  assert.ok(!JSON.stringify(e).includes("secret"));
  const d1 = e.sources.find((s) => s.documentId === "d1");
  assert.equal(d1.location, "slide 7");
  assert.equal(d1.link, "/document?id=d1&slide=7");
  assert.deepEqual(d1.flags, ["may_be_outdated"]);
  assert.deepEqual(d1.matchedBy, ["semantic"]);
  assert.equal(d1.match, 0.9);
  assert.equal(e.conflicts.length, 1);
  assert.equal(e.signals.freshness, 0.5); // d1 of the 2 cited documents is stale
  assert.deepEqual(e.weights, DEFAULT_CONFIDENCE_SETTINGS.weights);
});

test("a source removed or made inaccessible later shows as unavailable, without its title", () => {
  const e = buildExplanation({
    question: Q,
    chunks: HIGH,
    documents: [{ documentId: "d1", title: "Kept.pdf" }, { documentId: "d2", title: "Gone.pdf" }],
    conflicts: [{ documentIds: ["d1", "d2"], summary: "x" }],
  });
  const r = redactExplanation(e, new Set(["d1"]));
  assert.ok(!JSON.stringify(r).includes("Gone.pdf"));
  assert.ok(!JSON.stringify(r).includes("d2"));
  const gone = r.sources.find((s) => s.unavailable);
  assert.equal(gone.match, 0.75);
  assert.equal(r.conflicts.length, 0);
  assert.equal(redactExplanation(null, []), null); // old messages: band only, no panel
});

test("answers.confidence setting: registered, validated, defaults on bad values", () => {
  assert.ok(SETTINGS_REGISTRY["answers.confidence"]);
  assert.deepEqual(SETTINGS_REGISTRY["answers.confidence"].default, DEFAULT_CONFIDENCE_SETTINGS);
  assert.ok(validConfidenceSettings(DEFAULT_CONFIDENCE_SETTINGS));
  const bad = [
    null, [], {},
    { weights: { match: 1, agreement: 0, freshness: 0 }, bands: { high: 75, medium: 50 } },
    { weights: { match: 2, agreement: 0, freshness: 0, noConflict: 0 }, bands: { high: 75, medium: 50 } },
    { weights: { match: 0, agreement: 0, freshness: 0, noConflict: 0 }, bands: { high: 75, medium: 50 } },
    { weights: DEFAULT_CONFIDENCE_SETTINGS.weights, bands: { high: 50, medium: 75 } },
    { weights: DEFAULT_CONFIDENCE_SETTINGS.weights, bands: { high: 75.5, medium: 50 } },
    { ...DEFAULT_CONFIDENCE_SETTINGS, extra: 1 },
  ];
  for (const value of bad) {
    assert.equal(validConfidenceSettings(value), false, JSON.stringify(value));
    assert.throws(() => validateSetting("answers.confidence", value));
  }
  assert.equal(confidenceSettings({ junk: true }), DEFAULT_CONFIDENCE_SETTINGS);
});

test("feedback reasons", () => {
  assert.deepEqual(Object.keys(FEEDBACK_REASONS), ["wrong", "incomplete", "outdated", "not_relevant"]);
  assert.ok(isFeedbackReason("outdated"));
  assert.ok(!isFeedbackReason("toString"));
  assert.ok(!isFeedbackReason("spam"));
});

function fakeGapDb(existing = null) {
  const calls = [];
  const db = {
    calls,
    knowledgeGap: {
      findFirst: async (args) => { calls.push(["find", args]); return existing; },
      create: async ({ data }) => { calls.push(["create", data]); return { id: "g-new", ...data }; },
      update: async ({ where, data }) => { calls.push(["update", where, data]); return { ...existing, ...data }; },
    },
    orgMessage: { update: async ({ where, data }) => { calls.push(["message", where, data]); return {}; } },
  };
  db.$transaction = async (fn) => fn(db);
  return db;
}

test("Report a knowledge gap: creates a gap linked to the answer's search event", async () => {
  const db = fakeGapDb();
  const message = { id: "m1", explanation: { score: 30 }, searchEvent: { id: "se1", normalizedQuery: "the thing from last year", resultCount: 4, confidence: "low" } };
  const now = new Date("2026-12-09T10:00:00Z");
  const { gap, alreadyReported } = await reportKnowledgeGap(db, { orgId: "o1", message, question: "x", now });
  assert.equal(alreadyReported, false);
  assert.equal(gap.topic, "the thing from last year");
  assert.deepEqual(gap.queryIds, ["se1"]);
  assert.equal(gap.lowConfidenceCount, 1);
  assert.equal(db.calls[0][1].where.orgId, "o1");
  const [, where, data] = db.calls.find((c) => c[0] === "message");
  assert.equal(where.id, "m1");
  assert.equal(data.explanation.gapReportedAt, now.toISOString());
  assert.equal(data.explanation.score, 30); // the rest of the explanation is kept
});

test("Report a knowledge gap: bumps an existing gap once, then is idempotent", async () => {
  const db = fakeGapDb({ id: "g1", topic: "x", gapScore: 5, queryIds: ["old", "se1"] });
  const message = { id: "m1", explanation: null, searchEvent: { id: "se1", normalizedQuery: "x", resultCount: 2, confidence: "low" } };
  const { gap } = await reportKnowledgeGap(db, { orgId: "o1", message });
  assert.equal(gap.gapScore, 5 + REPORT_WEIGHT);
  assert.deepEqual(gap.queryIds, ["se1", "old"]);
  const again = await reportKnowledgeGap(fakeGapDb(), { orgId: "o1", message: { ...message, explanation: { gapReportedAt: "2026-12-09" } } });
  assert.equal(again.alreadyReported, true);
  assert.equal(normalizeTopic("  Tell  ME "), "tell me");
});

test("wiring: chat route, history, feedback, gap route and E30", () => {
  const chat = read("src/app/api/org/[orgId]/chat/route.js");
  assert.match(chat, /explainAnswer\(/);
  assert.match(chat, /confidenceScore, explanation/);
  assert.doesNotMatch(chat, /function computeConfidence/);
  assert.match(chat, /rephraseSuggestions\(/);
  const history = read("src/app/api/org/[orgId]/chat/[conversationId]/route.js");
  assert.match(history, /redactMessagesForViewer\(/);
  const feedback = read("src/app/api/org/[orgId]/chat/[conversationId]/message/[messageId]/route.js");
  assert.match(feedback, /ALLOWED_FEEDBACK = new Set\(\["up", "down"\]\)/); // ranking code reads up/down
  assert.match(feedback, /feedbackReason/);
  const gap = read("src/app/api/org/[orgId]/chat/[conversationId]/message/[messageId]/gap/route.js");
  assert.match(gap, /userId: user\.id/); // only the asker's own answers
  assert.match(gap, /KNOWLEDGE_GAP_REPORTED/);
  assert.match(read("src/lib/analytics/quality.mjs"), /feedbackReasons/);
  const page = read("src/app/(app)/org/[orgId]/chat/page.jsx");
  assert.match(page, /<WhyThisAnswer/);
  assert.match(page, /<LowConfidenceBanner/);
  assert.match(page, /<AnswerFeedback/);
  // Feedback buttons on every finished answer, not only ones with sources.
  assert.match(page, /m\.role === 'assistant' && !m\.streaming && \(\s*<AnswerFeedback/);
});
