// The three ways to search on the Knowledge Search page.
export const SEARCH_MODES = [
  ["hybrid", "Hybrid", "Hybrid blends exact keywords with meaning-based matches."],
  ["keyword", "Keyword", "Keyword finds documents containing the words you type."],
  ["semantic", "Semantic", "Semantic finds documents by meaning, even when the wording differs."],
];
export const searchMode = (value) => (SEARCH_MODES.some(([key]) => key === value) ? value : "hybrid");

/** Whether a mode needs the org's AI key (query rewriting and embeddings). */
export const usesEmbeddings = (mode) => mode !== "keyword";

/**
 * What hybridOrgSearch gets per mode. Hybrid is the full retrieval, unchanged.
 * Keyword leaves out embeddings, synonyms and related documents, so every
 * result contains the words typed; semantic leaves out word matching.
 */
export function retrievalInputs(mode, { query, queries, embeddings, ontologyEnabled = true }) {
  if (mode === "keyword") return { queries: [query], embeddings: [], exactTermQuestion: query, ontologyEnabled: false, relatedDocuments: false };
  if (mode === "semantic") return { queries: [], embeddings, exactTermQuestion: null, feedbackQuestion: query, ontologyEnabled: false, relatedDocuments: false };
  return { queries, embeddings, exactTermQuestion: query, ontologyEnabled };
}
