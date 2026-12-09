// EKP E10 (F1-M1): answer confidence score and "Why this answer" explanation.
// Pure functions only (no database, no model calls), so the scoring method can
// be unit-tested with fixtures and imported from anywhere.
//
// Method v1, documented for NYPA (E10.1). A score from 0 to 100 is the weighted
// mean of four retrieval signals, each from 0 to 1:
//   match       how well the best cited passage matches the question (how many
//               sources back it up is the agreement signal). A passage's match
//               is the higher of
//                 - meaning: vector similarity (1 − distance), calibrated so
//                   0.2 or less is no match and 0.6 or more is a full match
//                   (text-embedding-3-small rarely goes above 0.6 for a passage
//                   that answers the question)
//                 - words: the share of the question's distinctive words found
//                   in the passage or its title. Most of them (75%+) is a
//                   strong match (0.85); fewer count proportionally.
//   agreement   how many distinct documents support the answer
//               (1 → 0.3, 2 → 0.7, 3+ → 1.0; a document supports it when its
//               best passage matches at least SUPPORT_MATCH)
//   freshness   share of cited documents that aren't flagged as possibly
//               outdated or replaced by a newer document
//   noConflict  1 when no two cited documents are flagged as conflicting
// Weights and band edges are the org setting `answers.confidence`.

export const CONFIDENCE_METHOD = "v1";

export const DEFAULT_CONFIDENCE_SETTINGS = Object.freeze({
  weights: Object.freeze({ match: 0.5, agreement: 0.25, freshness: 0.15, noConflict: 0.1 }),
  bands: Object.freeze({ high: 75, medium: 50 }),
});

export const SIGNALS = Object.freeze(["match", "agreement", "freshness", "noConflict"]);

/** Vector similarity at or below this is no match; at or above FULL, a full match. */
export const SEMANTIC_FLOOR = 0.2;
export const SEMANTIC_FULL = 0.6;
/** A strong word match: most of the question's distinctive words are present. */
export const KEYWORD_MATCH = 0.85;
export const KEYWORD_STRONG_COVERAGE = 0.75;
/** A document "supports" the answer when its best passage matches at least this. */
export const SUPPORT_MATCH = 0.5;

export const FEEDBACK_REASONS = Object.freeze({
  wrong: "Wrong",
  incomplete: "Incomplete",
  outdated: "Outdated",
  not_relevant: "Not relevant",
});

const unit = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
const percent = (x) => Number.isInteger(x) && x >= 0 && x <= 100;

export function validConfidenceSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { weights, bands } = value;
  if (Object.keys(value).some((k) => k !== "weights" && k !== "bands")) return false;
  if (!weights || typeof weights !== "object" || Array.isArray(weights)) return false;
  if (Object.keys(weights).length !== SIGNALS.length || !SIGNALS.every((k) => unit(weights[k]))) return false;
  if (!SIGNALS.some((k) => weights[k] > 0)) return false;
  if (!bands || typeof bands !== "object" || Array.isArray(bands)) return false;
  if (Object.keys(bands).length !== 2 || !percent(bands.high) || !percent(bands.medium)) return false;
  return bands.medium < bands.high;
}

/** Settings as stored, falling back to the defaults when missing or invalid. */
export function confidenceSettings(value) {
  return validConfidenceSettings(value) ? value : DEFAULT_CONFIDENCE_SETTINGS;
}

const clamp01 = (x) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
const round2 = (x) => Math.round(x * 100) / 100;

// Words that don't say what a question is about, including vague time words
// ("the thing from last year" names nothing a document could match on).
const STOPWORDS = new Set(`a an and are as at be been being but by can could did do does doing for from had has have how i if in into is it its
me my of on or our should so than that the their them then there these they this those to too us was we were what when where which who whom why
will with would you your about above after again against all also any because before below between both during each few further here just more
most must no nor not now only other out over own same some such through under until up very while tell show give find know explain describe list
please need want get got make thing things stuff something anything everything someone anyone info information detail details about regarding
long often much many kind kinds type types way ways
last year years month months week weeks day days today yesterday recent recently new old ago time times ever say says said use used using one two`.split(/\s+/));

const stem = (w) => w.slice(0, 6);

/** The question's distinctive words (lower case, stemmed to 6 letters). Codes and numbers are kept. */
export function questionTerms(question) {
  const words = String(question || "").toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || [];
  const terms = new Set();
  for (const w of words) {
    const code = /\d/.test(w);
    if (!code && (w.length < 3 || STOPWORDS.has(w))) continue;
    terms.add(code ? w : stem(w));
  }
  return [...terms];
}

/** Share of the terms found in the chunk's text or its document's title, 0–1. */
export function termCoverage(chunk, terms) {
  if (!terms?.length || !chunk) return 0;
  const text = `${chunk.filename || ""} ${chunk.text || ""}`.toLowerCase();
  const words = new Set();
  for (const w of text.match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || []) {
    words.add(/\d/.test(w) ? w : stem(w));
    if (w.includes("-")) for (const part of w.split("-")) words.add(/\d/.test(part) ? part : stem(part));
  }
  return terms.filter((t) => words.has(t)).length / terms.length;
}

function semanticMatch(chunk) {
  if (chunk?.relationshipDerived) return 0;
  const distance = chunk?.distance === undefined || chunk?.distance === null ? NaN : Number(chunk.distance);
  if (!Number.isFinite(distance)) return 0;
  return clamp01((1 - distance - SEMANTIC_FLOOR) / (SEMANTIC_FULL - SEMANTIC_FLOOR));
}

function keywordMatch(chunk, terms) {
  const coverage = termCoverage(chunk, terms);
  return coverage >= KEYWORD_STRONG_COVERAGE ? KEYWORD_MATCH : coverage * 0.6;
}

/** Match strength of one retrieved chunk for the question's terms, from 0 to 1. */
export function chunkMatch(chunk, terms = []) {
  if (!chunk) return 0;
  let match = Math.max(semanticMatch(chunk), keywordMatch(chunk, terms));
  // Added through a document relationship (knowledge graph), not by matching
  // the question: worth at most 0.5, so it never makes an answer High alone.
  if (chunk.relationshipDerived) match = Math.max(match, clamp01(Number(chunk.vectorScore || 0)) * 0.5);
  return clamp01(match);
}

/** What found this chunk: semantic (meaning), keyword (words), term (taxonomy), graph. */
export function chunkMatchedBy(chunk, terms = []) {
  const by = [];
  if (semanticMatch(chunk) > 0) by.push("semantic");
  if (termCoverage(chunk, terms) >= 0.5) by.push("keyword");
  if (Number(chunk?.ontologyBoost || 0) > 0) by.push("term");
  if (chunk?.relationshipDerived) by.push("graph");
  return by;
}

export function agreementScore(supportingDocuments) {
  if (supportingDocuments >= 3) return 1;
  if (supportingDocuments === 2) return 0.7;
  if (supportingDocuments === 1) return 0.3;
  return 0;
}

export function bandFor(score, bands = DEFAULT_CONFIDENCE_SETTINGS.bands) {
  if (score === null || score === undefined) return "low";
  if (score >= bands.high) return "high";
  if (score >= bands.medium) return "medium";
  return "low";
}

/**
 * chunks → per-document evidence, best match first:
 * [{ documentId, match, matchedBy, chunks }]
 */
export function documentEvidence(chunks, terms = []) {
  const byDoc = new Map();
  for (const chunk of chunks || []) {
    const id = chunk?.document_id;
    if (!id) continue;
    const entry = byDoc.get(id) || { documentId: id, match: 0, matchedBy: new Set(), chunks: 0 };
    entry.match = Math.max(entry.match, chunkMatch(chunk, terms));
    for (const by of chunkMatchedBy(chunk, terms)) entry.matchedBy.add(by);
    entry.chunks += 1;
    byDoc.set(id, entry);
  }
  return [...byDoc.values()]
    .map((e) => ({ ...e, matchedBy: [...e.matchedBy] }))
    .sort((a, b) => b.match - a.match);
}

/**
 * The confidence score for an answer.
 *   question     what the user asked
 *   chunks       retrieved chunks the answer was given (already F1-filtered)
 *   outdatedIds  cited documents flagged May be outdated or superseded
 *   conflicts    [{ documentIds: [a, b] }] among the cited documents
 * Returns { score, band, signals }, with score null when nothing was retrieved.
 */
export function computeConfidenceScore({ question = "", chunks = [], outdatedIds = [], conflicts = [], settings } = {}) {
  const { weights, bands } = confidenceSettings(settings);
  const terms = questionTerms(question);
  const evidence = documentEvidence(chunks, terms);
  if (!evidence.length) return { score: null, band: "low", signals: null };

  const outdated = new Set(outdatedIds);
  const cited = new Set(evidence.map((e) => e.documentId));
  const raw = {
    match: evidence[0].match, // documentEvidence is sorted best first
    agreement: agreementScore(evidence.filter((e) => e.match >= SUPPORT_MATCH).length),
    freshness: evidence.filter((e) => !outdated.has(e.documentId)).length / evidence.length,
    noConflict: (conflicts || []).some((c) => (c.documentIds || []).every((id) => cited.has(id))) ? 0 : 1,
  };
  const total = SIGNALS.reduce((s, k) => s + weights[k], 0);
  const score = Math.round((100 * SIGNALS.reduce((s, k) => s + weights[k] * raw[k], 0)) / total);
  const signals = Object.fromEntries(SIGNALS.map((k) => [k, round2(raw[k])]));
  return { score, band: bandFor(score, bands), signals };
}

/**
 * The saved "Why this answer" explanation (OrgMessage.explanation).
 *   documents  per cited document: { documentId, title, sourceSystem, contentType,
 *              location, link, lastUpdated, mayBeOutdated, superseded }
 *              — only documents the asker can open (built after F1 filtering)
 */
export function buildExplanation({ question = "", chunks = [], documents = [], conflicts = [], settings } = {}) {
  // Only chunks of the cited documents count, so nothing else can shape the score.
  const cited = new Set(documents.map((d) => d.documentId));
  chunks = (chunks || []).filter((c) => cited.has(c?.document_id));
  const outdatedIds = documents.filter((d) => d.mayBeOutdated || d.superseded).map((d) => d.documentId);
  const { score, band, signals } = computeConfidenceScore({ question, chunks, outdatedIds, conflicts, settings });
  const evidence = new Map(documentEvidence(chunks, questionTerms(question)).map((e) => [e.documentId, e]));
  const sources = documents
    .filter((d) => evidence.has(d.documentId))
    .map((d) => {
      const e = evidence.get(d.documentId);
      const flags = [];
      if (d.mayBeOutdated) flags.push("may_be_outdated");
      if (d.superseded) flags.push("superseded");
      return {
        documentId: d.documentId,
        title: d.title || "Untitled document",
        sourceSystem: d.sourceSystem || "manual",
        contentType: d.contentType || "file",
        match: round2(e.match),
        matchedBy: e.matchedBy,
        location: d.location || null,
        link: d.link || null,
        lastUpdated: d.lastUpdated || null,
        flags,
      };
    })
    .sort((a, b) => b.match - a.match);
  const shown = new Set(sources.map((s) => s.documentId));
  const { weights, bands } = confidenceSettings(settings);
  return {
    score,
    band,
    method: CONFIDENCE_METHOD,
    weights: { ...weights },
    bands: { ...bands },
    signals,
    sources,
    conflicts: (conflicts || [])
      .filter((c) => (c.documentIds || []).length === 2 && c.documentIds.every((id) => shown.has(id)))
      .map((c) => ({ documentIds: c.documentIds, summary: String(c.summary || "").slice(0, 400) })),
  };
}

/**
 * An explanation as the asker may see it now: sources they can no longer open
 * (deleted, archived, access removed) keep only their match, with no title,
 * and conflicts naming them are dropped.
 */
export function redactExplanation(explanation, accessibleIds) {
  if (!explanation || typeof explanation !== "object") return null;
  const ok = new Set(accessibleIds);
  const sources = (explanation.sources || []).map((s) =>
    ok.has(s.documentId)
      ? s
      : { documentId: null, unavailable: true, match: s.match, matchedBy: s.matchedBy || [], flags: [] }
  );
  const conflicts = (explanation.conflicts || []).filter((c) => (c.documentIds || []).every((id) => ok.has(id)));
  return { ...explanation, sources, conflicts };
}

export function isFeedbackReason(value) {
  return Object.hasOwn(FEEDBACK_REASONS, value);
}
