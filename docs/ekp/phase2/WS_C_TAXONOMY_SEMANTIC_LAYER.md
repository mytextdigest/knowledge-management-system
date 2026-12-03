# Workstream C: Taxonomy & Semantic Layer (Phase 2)

|                       |                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------- |
| **Owner**             | Sandeep                                                                               |
| **Reviewer**          | Johurul                                                                               |
| **Requirements**      | E15, E16, E3, E4 (+ RFP §6 A1 for term sets)                                          |
| **Foundations used**  | F1 document access, F2 audit, F3 scheduled jobs, F5 org settings, F7 search service (built by D) |
| **Phase 2 window**    | Mon 2 Nov – Tue 24 Nov 2026 (code-complete), integration to Mon 30 Nov                 |
| **Branch**            | `feature/ekp-ws-c` (one branch for the phase, one PR per milestone; see [PHASE2_OVERVIEW.md](PHASE2_OVERVIEW.md) §3) |
| **Status**            | C-M1 merged to `dev` (PR #35, 2026-11-10). C-M2 merged (PR #38, 2026-11-16). C-M3 and C-M4 outlined, detail each before it starts. |

**Source documents (don't copy from them, link to them):**

- Requirements and acceptance criteria: [KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md](../KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md) (§4.1 E3, E4; §4.5 E15, E16)
- Architecture and design: [KMS_EKP_IMPLEMENTATION_SPECIFICATION.md](../KMS_EKP_IMPLEMENTATION_SPECIFICATION.md) (§4 F7; §5.3)
- NYPA's answers: `docs/ekp/Copy of Attachment 5 - Q+A format NYPA Response_updated10.22.26.xlsx` (cited "Q&A #n") and the summary [NYPA_RFP_QA_Implications_2026-10-24.pdf](../NYPA_RFP_QA_Implications_2026-10-24.pdf)
- Plan, workflow and status board: [EKP_IMPLEMENTATION_PLAN.md](../EKP_IMPLEMENTATION_PLAN.md) · Phase 2 calendar and shared files: [PHASE2_OVERVIEW.md](PHASE2_OVERVIEW.md)

## 1. Scope

| Milestone | Covers (PRS FR numbers) | Due | Demo |
| --- | --- | --- | --- |
| **C-M1** Taxonomy exists | E15.1, E15.2, E15.3, E15.7 + default Category term set | **Fri 6 Nov** | An admin builds a 3-level term set with synonyms; existing documents show their category as a term |
| **C-M2** Semaphore import | E16.1, E16.2, E16.3, E16.4, E16.5, E15.5 | **Fri 13 Nov** | A SKOS (TTL) export is imported as a read-only term set; a re-import with changes updates it; a synced SharePoint file shows its existing tags as KMS terms |
| **C-M3** Auto-tagging + ontology search | E15.4, E15.6, E3.1–E3.3 | **Fri 20 Nov** | A new document is auto-tagged from the term set; a synonym search finds a document that contains neither word; the evaluation score improves |
| **C-M4** Facets + tuning | E4.1–E4.4, E3.4 | **Tue 24 Nov** | Narrow search results by a parent term, then a child term; counts are correct and differ for a member and a guest |

**Out of scope for Phase 2:**

- **Direct Semaphore API connector.** NYPA says Semaphore "can be reached by API" (Q&A #177), but we have no instance before award. The importer is built behind an interface so the connector can be added after award. File import (SKOS/CSV) covers E16.2's "must".
- **Tag write-back to SharePoint managed metadata** (E32.6). Nice-to-have, after award.
- **Ontology editing** (relations beyond broader/narrower/related, classes, properties). NYPA has "taken initial steps" towards an ontology (Q&A #207) and expects nothing from the knowledge graph "beyond taxonomy-driven search, navigation, and content discovery" (Q&A #193). Our existing knowledge graph (E17) covers discovery.
- Taxonomy development, metadata mapping and content clean-up as a service. **NYPA does these itself** (Q&A #104, #105). We give them the tools.

## 2. What NYPA told us about taxonomy (Q&A, 22 Oct update)

### 2.1 The facts

| Topic | NYPA's answer | Q&A # |
| --- | --- | --- |
| **Tool** | Progress Semaphore. | 59 |
| **Size** | About **2,600 terms in 8 levels**. | 17, 177 |
| **Where it lives** | The model is managed in Semaphore and **synced into the SharePoint term store**. Semaphore can be reached by API. | 177 |
| **NYPA and Canals** | One enterprise taxonomy that contains both NYPA and Canals concepts, "much more robustly fleshed out for NYPA". | 177 |
| **Classification today** | The Semaphore licence includes **Classification Server** and the SharePoint term-store integration. Semaphore auto-classification runs today across **60 SharePoint Online sites and 200 libraries, about 250,000 items** tagged. | 128 |
| **Export** | The taxonomy can be exported as **SKOS / RDF / TTL** if an alternative tool is selected. The model is "portable". | 113, 222 |
| **Semaphore's future** | Under contract to the end of 2026; continued use is "TBD as a result of this RFP". NYPA says it "could either replace or work with" the existing tool, and asks vendors to "evaluate all taxonomy and ontology management solutions inclusive of Semaphore". NYPA is "open to the best possible solution". | 60, 113, 200, 222 |
| **Build or reuse** | **Leverage and enhance the existing taxonomy**; don't design a new one. NYPA has an existing enterprise taxonomy model and has taken initial steps towards an ontology. | 186, 207 |
| **Standards** | No enterprise-wide standard for the taxonomy tool. | 171 |
| **Who does the taxonomy work** | **NYPA**: taxonomy/ontology development, metadata mapping, content remediation. The KM team is product owner and approves deliverables and machine-generated outputs. | 104, 105, 164 |
| **Existing metadata** | Content stays in place. If knowledge-base content is moved, **its existing metadata must be preserved**. The solution "should allow for metadata enrichment of content". | 194, 223, 234 |
| **Knowledge graph** | NYPA has none today and expects the vendor to build one. Embedded or standalone is fine. No use cases beyond taxonomy-driven search, navigation and discovery for now. | 116, 193, 227 |
| **AI at go-live** | Auto-tagging and metadata generation are wanted "ideally" in the initial phase. Human review of AI output is required but should be light, stricter for critical content. | 195, 224 |
| **Throughput** | Classify large volumes, "e.g. 500 documents in 30 minutes" (a firm minimum, NFR-5). Vendors must state measured performance figures in the proposal. | 65, 230 |
| **Portability** | All data and metadata must be exportable in standard, non-proprietary formats. | 155 |
| **Competition** | At least one other bidder plans to "work with NYPA's Progress Semaphore models and SharePoint term store rather than replace them". | 16 |

### 2.2 What this means for the design

1. **Two modes, one model.** KMS must work **with** Semaphore (Semaphore is master, KMS term sets are read-only copies, E16.4) and also be able to **be** the taxonomy master if NYPA drops Semaphore after 2026 (local, editable term sets, E15). Both are the same `TermSet` model with `source: external | local`. A local set can be created by importing NYPA's SKOS export and then switching it to `local`.
2. **Two identifiers per term.** Semaphore exports SKOS concepts with URIs. The SharePoint term store holds the synced copy with term GUIDs, and the tags on SharePoint items carry those GUIDs. Each `Term` stores both `externalId` (SKOS concept URI) and `termStoreGuid`, so imported terms and SharePoint tags meet on the same term. How the two are matched is open question CQ-1.
3. **Use existing tags before AI.** About 250,000 items already carry Semaphore tags. A SharePoint document that arrives with term-store tags (`A-23`, built by Johurul in E-M1) is tagged from them (`DocumentTerm.source: "source_system"`). Auto-classification only suggests extra terms for it, or tags documents that have none. This is also our answer to the competitor in Q&A #16.
4. **Scale to 2,600 terms and 8 levels.** The tree editor loads children lazily and has search. Classification can't put 2,600 terms in one prompt, so it shortlists candidate terms first (see C-M3).
5. **NYPA configures, we don't curate.** Every taxonomy change is made in admin settings and audit-logged (NFR-2, NFR-3). AI-proposed terms (E15.6) and AI tags stay suggestions until a reviewer accepts them, with one-click and bulk accept to keep review light (Q&A #195).
6. **One taxonomy for NYPA and Canals** (Q&A #177). Don't model per-entity term sets. Departments already scope documents.
7. **Export.** Term sets are exportable as SKOS (TTL) and CSV (NFR-12, Q&A #155). This also proves the "portable" claim in the demo. Stretch for C-M4.

## 3. Working assumptions

| # | Assumption | Why | Cost if wrong |
| --- | --- | --- | --- |
| CS-1 | NYPA can give us a **SKOS TTL or RDF/XML export** after award; before award we test with a synthetic 2,600-term, 8-level SKOS file plus a public SKOS vocabulary | Q&A #113 | None for the importer. Mapping quirks are fixed on the real file. |
| CS-2 | Synced SharePoint tags carry the **term-store GUID**, which we can join to imported terms | Q&A #128, #177 | Fall back to matching by label path (CQ-1). |
| CS-3 | One **default "Category" term set** replaces the hard-coded 7-value `CATEGORY_TAXONOMY` in `worker/classify.js`; `Document.category` is kept and written in parallel during Phase 2 | Existing filters, health panel and classification review read `category` | Removing `category` later is a separate clean-up. |
| CS-4 | **Facets come from metadata fields** (E15.3) chosen by an admin, not from every term set | E4.4 | None. |
| CS-5 | We can test the **SharePoint term store via Graph** in our tenant (`nextgenerationinnovation.onmicrosoft.com`) | Semaphore syncs into it (Q&A #177) | If the app-only permission isn't grantable with `Sites.Selected`, the term-store import stays a spike and file import is the path. |

## 4. Shared design (decided once for the workstream)

### 4.1 Data model (in `P2-1`)

> **Already in the schema (`P2-1`, 2026-10-29).** All Phase 2 models and fields for C, D and E are in `prisma/schema.prisma` and one migration, `20261029070816_ekp_p2_schema`. You don't write a migration for them. Field-level detail and the reasons for each shape: [PHASE2_SCHEMA_CHANGES.md](PHASE2_SCHEMA_CHANGES.md) §4. If you need a change, see that doc's §8.

| Model | Key fields | Notes |
| --- | --- | --- |
| `TermSet` | `orgId`, `name`, `description`, `source` (`local` \| `external`), `readOnly`, `externalId`, `importFormat`, `lastImportedAt`, `createdById` | Unique (`orgId`, `name`). `readOnly` is true while an external tool is master (E16.4) |
| `Term` | `termSetId`, `parentId`, `label`, `normalizedLabel`, `description`, `status` (`active` \| `deprecated`), `mergedIntoId`, `ancestorIds String[]` (root first), `depth`, `sortOrder`, `externalId` (SKOS URI), `termStoreGuid`, `embeddingVec vector(1536)`, `embeddedAt` | Subtree and facet roll-up: `ancestor_ids @> ARRAY[termId]` (GIN index). A move rewrites `ancestorIds` for the subtree in one transaction. `parent` is `Restrict`: deprecate or merge, never delete with children. `embeddingVec` is read/written with `$queryRaw`, no ANN index |
| `TermSynonym` | `termId`, `label`, `normalizedLabel`, `kind` (`alt` \| `hidden`) | SKOS `altLabel` / `hiddenLabel`. Look up by `normalizedLabel` (lower-case, trimmed, single spaces) |
| `TermRelation` | `fromTermId`, `toTermId`, `kind` (`related`) | SKOS `related`, used by E3.3 |
| `MetadataField` | `orgId`, `key`, `name`, `termSetId`, `multi`, `required`, `facet`, `facetOrder` | Unique (`orgId`, `key`). E15.3, E4.4. Whether `required` or B's `metadata.requiredFields` setting drives the publish gate is open (schema doc SQ-3) |
| `DocumentTerm` | `documentId`, `termId`, `fieldId` (required), `source` (`manual` \| `auto` \| `source_system` \| `import`), `status` (`suggested` \| `accepted`), `confidence`, `createdById`, `acceptedById`, `acceptedAt` | Unique (`documentId`, `fieldId`, `termId`). `term` is `Restrict`: merge re-points tags before a term can go |
| `TermCandidate` | `orgId`, `topicId`, `label`, `normalizedLabel`, `suggestedTermSetId`, `suggestedParentId`, `status` (`pending` \| `accepted` \| `dismissed`), `acceptedTermId`, `decidedById`, `decidedAt` | E15.6 approvals. Unique (`orgId`, `normalizedLabel`) |
| `TaxonomyImport` | `orgId`, `termSetId`, `format` (`skos_ttl` \| `skos_rdfxml` \| `csv` \| `termstore`), `fileKey` (S3), `status` (`parsing` → `preview` → `applying` → `applied`, or `failed` / `discarded`), `summary Json`, `error`, `appliedAt` | E16.3 dry run: parse to a preview, apply later |

Unique label under one parent is enforced by the API, not the database (root terms have `parentId = NULL`, and Postgres treats NULLs as distinct).

**Merge and deprecate (E15.5):** merging term X into Y sets `X.status = deprecated`, `X.mergedIntoId = Y` and moves X's `DocumentTerm` rows to Y in one transaction. Deprecating without a target keeps the tags but hides the term from new tagging. Both write `taxonomy.changed` audit events with before/after.

### 4.2 APIs

All under `/api/org/[orgId]/taxonomy/`, org admin for writes (dept_admin read), guests read-only:
`term-sets` (list/create/update/delete), `term-sets/[id]/terms?parentId=` (lazy children), `terms/[id]` (update, move, deprecate, merge), `terms/search?q=` (labels + synonyms), `fields` (metadata fields), `term-sets/[id]/import` (file upload), `term-sets/[id]/export?format=ttl|csv`, `candidates` (E15.6).
Tagging: `/api/documents/[id]/terms` (list, add, remove, accept suggestion), using the document's existing edit permission.

### 4.3 Where search changes live

D builds the **F7 search service** (`src/lib/search/searchService.js`) in D-M1. C adds to it from C-M3: `expandQueryWithTerms`, a term boost (`w_term`) in the hybrid score, and `facets` in the response. **C doesn't change `hybridSearch.js` directly before D-M1 merges.** Facet counts and term filters always go through the F1 access predicate (E4.3, NFR-1).

## 5. Milestones

Each milestone ends with a PR from `feature/ekp-ws-c` into `dev`, opened one working day before the due date, and a demo on `dev` at the weekly meeting.

### C-M1 Taxonomy exists (due Fri 6 Nov)

- **Build:** `C-2` schema: already done in `P2-1` (§4.1). `C-3` default Category term set: an idempotent script (`scripts/ekp/p2/c3-default-category-termset.mjs`, schema doc §4.3) seeds the 7 categories per org, backfills `DocumentTerm` from `Document.category`, and `classify.js` dual-writes. `C-4` admin page **Settings → Taxonomy**: term-set list, lazy tree editor (create, nest, rename, reorder, deprecate, merge), synonyms and description per term, tree search; every change audited. `C-5` metadata fields (bound to a term set, single/multi, required) and manual tagging on the document page.
- **Edge cases:** a cycle when moving a term (reject); deleting a term set that has tags (block, offer deprecate); a guest or member calling write APIs (403); duplicate labels under one parent (reject).
- **Demo script:** (1) As org admin, create term set "Asset Type" with 3 levels and synonyms. (2) Merge two terms; a document tagged with the old one now shows the new one. (3) Open an existing document: its category shows as a term. (4) As a member, the editor is read-only.
- **Acceptance:** 3-level term set with synonyms built through the UI; merge re-points tags; all changes appear in the audit log; member and guest can't write.

### C-M2 Semaphore import (due Fri 13 Nov)

- **Build:** `C-6` importers `src/lib/taxonomy/import/{skos,csv}.js` behind one `TaxonomySource` interface: SKOS RDF/XML and TTL (`prefLabel`, `altLabel`, `hiddenLabel`, `broader`/`narrower`, `related`, `definition`, concept schemes), CSV (path or parent column, synonyms column). Creates `TermSet` with `source: external, readOnly: true`. `C-7` re-sync: diff by `externalId`; adds, updates labels, moves, and deprecates removed terms without dropping tags (E16.3); a dry-run summary before applying. `C-8` map `A-23`'s `DocumentSourceTag` rows to terms (by `termStoreGuid`, then label path) into `DocumentTerm` with `source: source_system`; run on import and after each SharePoint sync. `C-9` spike: read the SharePoint term store through Graph in the test tenant.
- **Scale:** a synthetic 2,600-term, 8-level SKOS fixture imports in under a minute and the tree stays responsive.
- **Demo script:** (1) Import the TTL file; show the 8-level tree as read-only. (2) Edit the file (rename a term, remove one, add one) and re-import; show the dry-run diff, then apply; tagged documents keep their tags. (3) In the test tenant, a SharePoint file with a managed-metadata value is synced and shows that term in KMS.
- **Acceptance:** PRS E16 acceptance (SKOS import, re-import with changes, SharePoint item arrives with its terms).

### C-M3 Auto-tagging + ontology search (due Fri 20 Nov)

- **Build:** `C-10` term-set classification in `worker/classify.js` (E15.4): embed term labels + synonyms + descriptions once per import; for each document, shortlist the top ~40 candidate terms by embedding similarity, then the model picks terms and confidences from the shortlist. Thresholds from F5. Below the threshold a tag is `suggested` and goes to review. Documents with `source_system` tags get only suggestions. Topics offered as candidate terms (E15.6, approve → term). `C-11` E3 in F7: match query n-grams to labels and synonyms, expand the keyword query with synonyms and narrower terms, boost documents tagged with matching, broader, narrower or related terms. Offline evaluation set (20–30 queries with expected documents on the NGI org, built with Simran, `D-13`): nDCG@10 with and without ontology signals.
- **Throughput:** 500 documents classified in 30 minutes (NFR-5, Q&A #65). Record the measured figure for the proposal (Q&A #230).
- **Demo script:** (1) Upload a document; it is tagged from the imported term set, with low-confidence tags waiting for review. (2) Search for a synonym that appears in neither the document nor its title: the document is found. (3) Show the evaluation report, with and without ontology.
- **Acceptance:** PRS E15 and E3 acceptance.

### C-M4 Facets + tuning (due Tue 24 Nov)

- **Build:** `C-12` F7 returns `facets: [{ fieldId, buckets: [{ termId, label, count, children }] }]` for admin-selected facet fields; counts roll up through `Term.ancestorIds` (`ancestor_ids @> ARRAY[termId]`) and are computed with the F1 predicate. A shared facet panel on the search page and the repository (expand/collapse, counts, combinable with department, source system, file type, date, lifecycle, owner). `C-13` E3.4 weights (`w_keyword`, `w_vector`, `w_term`, `w_graph`) in F5 settings with a reset-to-default. `C-14` export a term set as SKOS TTL and CSV (stretch).
- **Demo script:** (1) Search "transformer maintenance", pick the parent facet, then a child; counts update. (2) Same search as a guest: the counts are lower and don't reveal restricted documents. (3) Change a facet field's order in settings; the panel follows.
- **Acceptance:** PRS E4 acceptance; E4.3 checked with a member and a guest.

## 6. Open questions

| # | Question | Who decides | Default until decided |
| --- | --- | --- | --- |
| CQ-1 | Do term-store GUIDs equal anything in Semaphore's SKOS export, or do we match synced tags to imported terms by label path? | NYPA after award; test in C-9 | Store both ids; match GUID first, label path second, unmatched tags kept raw and reported |
| CQ-2 | Does the default Category term set stay once NYPA's taxonomy is imported, or is "Category" bound to an imported set? | Team review of C-M1 | Keep it; an admin can rebind the Category field |
| CQ-3 | Should auto-tags on documents that already carry Semaphore tags be suggestions only? | Team review of C-M3 | Yes (§2.2 point 3) |
| CQ-4 | Is `TermStore.Read.All` (app-only) grantable alongside `Sites.Selected` in NYPA's tenant? | NYPA's M365 governance team, after award | File import is the supported path |

## 7. Task tracker

> Source of truth for task status. Set `IN_PROGRESS` and `Started` when you begin, `DONE` and `Completed` when merged to `dev`, in the same PR. Record design changes as dated notes in §8.

| Status | Meaning |
| --- | --- |
| `TODO` | Not started |
| `IN_PROGRESS` | Being worked on |
| `REVIEW` | PR open |
| `DONE` | Merged to `dev` |
| `BLOCKED` | Waiting on a dependency or NYPA |
| `SKIP` | Deferred or out of scope |

| Task ID | Milestone · Title | Status | Assignee | Depends On | PR | Started | Completed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `C-1` | Finalize this document (shared design + C-M1), reviewed by Johurul | `DONE` | Sandeep | — | #35 | 2026-11-02 | 2026-11-10 |
| `C-2` | C-M1 · Schema: `TermSet`, `Term`, `TermSynonym`, `TermRelation`, `MetadataField`, `DocumentTerm`, `TermCandidate`, `TaxonomyImport` | `DONE` | Johurul | — | `P2-1` (`20261029070816_ekp_p2_schema`) | 2026-10-29 | 2026-10-29 |
| `C-3` | C-M1 · Default Category term set, backfill `DocumentTerm` from `Document.category`, dual-write in `classify.js` | `DONE` | Sandeep | `C-2` | #35 | 2026-11-02 | 2026-11-10 |
| `C-4` | C-M1 · Taxonomy admin: lazy tree editor, synonyms, deprecate/merge, search, audit | `DONE` | Sandeep | `C-2` | #35 | 2026-11-02 | 2026-11-10 |
| `C-5` | C-M1 · Metadata fields + manual tagging on the document page | `DONE` | Sandeep | `C-2` | #35 | 2026-11-02 | 2026-11-10 |
| `C-M1` | **Milestone PR + demo: Taxonomy exists** (due Fri 6 Nov) | `DONE` | Sandeep | `C-3`–`C-5` | #35 | 2026-11-02 | 2026-11-10 |
| `C-6` | C-M2 · SKOS (RDF/XML, TTL) + CSV importers behind `TaxonomySource`; read-only external sets | `DONE` | Sandeep | `C-M1` | #38 | 2026-11-12 | 2026-11-16 |
| `C-7` | C-M2 · Re-sync diff by `externalId` with dry run; deprecate removed terms without losing tags | `DONE` | Sandeep | `C-6` | #38 | 2026-11-12 | 2026-11-16 |
| `C-8` | C-M2 · Map `A-23` SharePoint tags (`DocumentSourceTag`) to terms, on import and after each sync | `DONE` | Sandeep | `C-6`, `E-3` | #38 | 2026-11-12 | 2026-11-16 |
| `C-9` | C-M2 · Spike: SharePoint term store via Graph in the test tenant | `DONE` | Sandeep | `C-6` | #38 | 2026-11-12 | 2026-11-16 |
| `C-M2` | **Milestone PR + demo: Semaphore import** (due Fri 13 Nov) | `DONE` | Sandeep | `C-6`–`C-8` | #38 | 2026-11-12 | 2026-11-16 |
| `C-10` | C-M3 · Term-set classification with candidate shortlist; suggestions + review; topics as candidate terms; throughput test | `IN_PROGRESS` | Sandeep | `C-M2` | #42 | 2026-11-19 | |
| `C-11` | C-M3 · E3 query expansion + term boost in F7; evaluation set and nDCG report (with `D-13`) | `IN_PROGRESS` | Sandeep | `C-M2`, `D-3` | #42 | 2026-11-19 | |
| `C-M3` | **Milestone PR + demo: Auto-tagging + ontology search** (due Fri 20 Nov) | `IN_PROGRESS` | Sandeep | `C-10`, `C-11` | #42 | 2026-11-19 | |
| `C-12` | C-M4 · Facets in F7 + shared facet panel (search, repository), F1-scoped counts, admin facet fields | `TODO` | Sandeep | `C-M3` | | | |
| `C-13` | C-M4 · Search weights in F5 settings (E3.4) | `TODO` | Sandeep | `C-11` | | | |
| `C-14` | C-M4 · Export term set as SKOS TTL / CSV (stretch) | `TODO` | Sandeep | `C-6` | | | |
| `C-M4` | **Milestone PR + demo: Facets + tuning** (due Tue 24 Nov) | `TODO` | Sandeep | `C-12`, `C-13` | | | |
| `C-15` | Update RTM for E3, E4, E15, E16; join `P2-INT` cross-testing (27–30 Nov) | `TODO` | Sandeep | `C-M4` | | | |

## 8. Implementation notes

Add a dated note when a task changes the design (e.g. `2026-11-05 · C-4: tree loads children lazily, 200 per page`).

- `2026-11-10 · C-M1 review (Johurul):` Fixed in PR #35 before merge: the taxonomy page now uses the app layout and has a sidebar entry (Admin → Taxonomy); terms are drawn as a tree under their parents (they were grouped by depth); synonyms, rename and merge were added to the API and UI; document tagging checks `canManageDocument` (it had its own owner/department check, which missed project-inherited departments and file ACLs); audit entries go through `logAudit()`; one label normalisation (`src/lib/taxonomy/labels.mjs`: NFKC, trimmed, single spaces, lower case).
- `2026-11-10 · C-3 / C-5 (manual vs automatic tags):` On a single-value field a person's choice wins. Saving a manual tag replaces the classifier's (`auto`) or back-fill (`import`) tag, and later classification runs skip a document that has a manual tag. A SharePoint tag (`source_system`) is never replaced; a conflicting manual choice is refused with 409 and the message to change it in SharePoint. The Category field and `Document.category` stay in step both ways: a Category tag updates `Document.category`, and a reviewer's category correction in classification review is written as the manual Category tag.
- `2026-11-10 · C-4 merge:` `POST /api/org/[orgId]/taxonomy/terms/merge` re-tags documents (dropping duplicates), moves the source's child terms and their subtrees under the target, adds the source's label and synonyms as synonyms of the target, and deprecates the source with `mergedIntoId`. Refused when the target is inside the source's subtree, or when both have a child with the same name. Audit action `taxonomy.term.merged`.
- `2026-11-10 · C-3:` The Category term set is seeded per org by the opt-in script (`node scripts/ekp/p2/c3-default-category-termset.mjs --org <id> [--apply]`, dry run without `--apply`). Until an org is seeded, classification writes no tags there. Run it for NGI before the C-M1 demo step 3.
- `2026-11-10 · C-4 / C-5 (moved to C-M2):` reorder and move (re-parent) in the tree editor, lazy loading of children (needed for the 2,600-term import), deleting a term set, and tagging from the document page (today tags are edited from the repository card's **Tags** button).
- `2026-11-16 · C-M2 review (Johurul):` Fixed in PR #38 before merge. There was no way to do a first import (every route needed an existing external set) and no UI; the Taxonomy page now has **Import a taxonomy** (file, format, new set or re-import, dry-run diff with warnings, then apply) and a **Re-import** button on imported sets. Routes: `POST /taxonomy/import/prepare` (dry run + confirmation token) and `POST /taxonomy/import/apply`, both taking `termSetId` or `newSetName`; the separate preview route was dropped.
- `2026-11-16 · C-6 parser:` `skos.mjs` reads full Turtle (`@base`/`BASE`, relative IRIs, long and single-quoted strings, numbers and booleans, blank nodes, collections) and RDF/XML (`rdf:Description` + `rdf:type`, typed nodes, nested nodes, `parseType`, `xml:base`, `xml:lang`, entities; DTDs refused), and SKOS-XL labels. Properties outside SKOS are ignored instead of failing the file. The `en` label wins over other languages; alt/hidden labels in other languages are skipped. A concept with several broader concepts keeps the first (Term has one parent) and one whose broader concept isn't in the file goes to the top level; both are listed as warnings in the preview. `skos:related` is stored as `TermRelation(kind=related)` and the scheme URI as `TermSet.externalId`. CSV with only a `path` column is allowed, with a warning that renames show as add + deprecate.
- `2026-11-16 · C-7 apply:` new terms get their ids up front and go in one `createMany` (parents first); on re-import only changed terms are updated, synonyms go in one `createMany`, relations are replaced. Measured on the shared Neon DB inside a rolled-back transaction: 2,601 SKOS terms in 9.2 s; a re-import with a rename, a move (subtree of 7) and a removal in 6.8 s. A synonym listed with a different kind keeps its stored kind and is reported instead of failing the import; over-long synonyms are skipped and descriptions cut at 1,000 characters.
- `2026-11-16 · C-8 mapping:` the SharePoint column → field map is stored in `OrgSetting` key `taxonomy.sharepoint_field_map` (not `scopeConfig`, which the sync rewrites from a start-of-run snapshot). The Taxonomy page lists the managed-metadata columns found on synced files; saving the map runs "map now" in batches of 500, the worker maps after each sync, and an import maps the fields bound to that set. Fields can now be created on imported sets. A GUID inside an imported concept URI is stored as `Term.termStoreGuid`, so tags match by GUID first; the term-set GUID check only applies when the set's `externalId` is a GUID (a SKOS scheme URI never matched, so every tag was skipped). A mapping failure is logged and no longer fails the file's sync.
- `2026-11-16 · C-9:` see [C9_GRAPH_TERMSTORE_SPIKE.md](C9_GRAPH_TERMSTORE_SPIKE.md): with `Sites.Selected` the app sees no term groups; `TermStore.Read.All` would be needed (CQ-4).
- `2026-11-16 · C-4 / C-5 items moved from C-M1, now done:` move (re-parent, subtree ancestors recomputed) and up/down reorder (`POST /taxonomy/terms/move`); delete a term set nobody is tagged from (`DELETE /taxonomy?id=`; the Category set can't be deleted); sets over 150 terms open collapsed and render only expanded branches (children are not fetched lazily from the server; the full set loads once, ~2,600 rows); tags can be edited from the document page (Details → Taxonomy tags).

- `2026-11-23 · C-M3 review corrections:` Taxonomy classification shortlists 40 terms using pgvector cosine distance, not all-vector JavaScript parsing. Org-level `classification.taxonomyThreshold` defaults to 0.78. CQ-3: any accepted SharePoint `source_system` tag makes all auto-tags suggestions, across every field. Search boosts accepted exact-term matches by 0.12 and related/broader/narrower matches by 0.06; expansion runs as independent keyword queries. Ontology cache TTL is 60 seconds with local mutation invalidation. Taxonomy admin includes topic candidate approvals and suggestion queue. D-13 shared fixture uses stable `m3-NNN` keys. **Measured nDCG@10 baseline/ontology and 500-document throughput: PENDING authenticated seeded environment; not asserted or marked DONE.**
- `2026-11-25 · C-M3 review fixes (Johurul):`
  - **Terms added after an import now get embeddings.** Import embeds the whole set, and classification now embeds any term added or changed since (editor, approved topic candidates, move, merge) before shortlisting. Before, those terms had no embedding and could never be picked. `embedded_at` stores the `updated_at` of the version embedded, so app/database clock differences can't cause re-embedding on every run. Writes are one `UPDATE` per batch of 96 (about 27 for 2,600 terms) instead of one per term.
  - **CQ-3 no longer drops tags.** When a document gains a SharePoint tag, its earlier auto-accepted tags become suggestions and are kept. Before, they were demoted and then deleted in the same step. Covered by a test in `c10-c11.test.mjs`.
  - **Shared fixture rebuilt** (`scripts/ekp/p2/fixtures/m3-corpus/`, same files on the D branch). Per topic, `m3-0NN` names the topic, `m3-1NN` only its narrower term, `m3-2NN` neither. No synonym (SKOS `altLabel`) appears in any document, so the 10 synonym and 5 narrower-synonym queries test what the ontology adds; the 10 label queries are the control. `m3-seed-corpus.mjs` builds the term set from `terms.ttl` with the C-M2 SKOS parser (one source of truth), as a local editable set, and adds two fixture departments, an inactive review policy with due and overdue reviews, two stale documents and a near-duplicate (`m3-030` of `m3-010`). `--remove` deletes all of it.

- C-M4 implementation candidate: repository facet rollups use distinct accepted document IDs and the existing repository access predicate; F7 search facets count the authorized corpus under the active filters and facets (not only the returned candidates; see the corrective note below). Search weights use F5 and preserve defaults. Export supports CSV and TTL. Live member/guest parity, full search candidate filtering, performance and integration acceptance remain pending.


### C-M4 corrective handoff / C-15 (2026-11-27)

- E3.1–3.4: existing hybrid and ontology retrieval preserved; settings registry and reset wiring covered by regression tests. Live persisted settings, ranking and nDCG remain pending.
- E4.1–4.4: shared FacetPanel on repository and dedicated hybrid search page (linked from repository). Counts cover the authorized corpus under active filters, not top-K or pagination; search text ranks results but does not narrow corpus counts. AND across selected fields, descendant rollup, distinct document counts. Repository browse and retrieval F1 policies remain distinct. SQL candidate constraints apply before vector, keyword, fallback, exact, ontology and graph limits. Live RBAC/ACL parity and performance remain pending.
- E15.1–15.7: prior taxonomy/classification implementation retained; do not promote acceptance without live hierarchy, merge, audit and classification checks.
- E16.1–16.5: existing import/mapping retained; export parser tests cover hierarchy, synonyms, escaping and related TTL links. CSV is spreadsheet-safe (formula-like values prefixed with apostrophe); CSV does not round-trip relations/status through existing importer. TTL uses stable KMS URNs, not original external IDs. Tenant sync and authorization acceptance remain pending.
- P2-INT: run the corrective suite and existing C suites; cross-test with A/B/D/E owners without modifying their branches. No live DB writes or migrations performed in this handoff.

Live acceptance checklist: compare counts against independently queried authorized documents for member, department admin and super admin; include ACL-denied, cross-org, deleted, retired and superseded fixtures; verify department scope with and without explicit department; test matching document outside old top-K, no matches, multiple fields, pagination, graph/exact fallback; check both UIs, reset persistence/audit/cache, export permissions and downloaded content; record measured latency and corpus size. Use an approved test environment only.

### C-M4 review fixes (2026-12-03)

- **Performance:** search no longer sends every visible document ID into the retrieval queries unless a filter or facet narrows the corpus; with no facet fields and no filters it skips the corpus scan entirely. The repository does the same (ID list only when a filter beyond the access rules is active).
- **Filters:** `CorpusFilterInputs` is pickers only: source system (Uploaded in KMS, SharePoint, ServiceNow), owner (Anyone, Owned by me), and on the search page department, file type, lifecycle and dates. No raw ID boxes.
- **Navigation:** Knowledge Search is in the sidebar under Knowledge Repository; each page links to the other in its description line.
- **UI consistency:** search page, facet panel (expand/collapse, count pills, removable chips), filter bar, taxonomy facet order and export card, and the weights reset button now use the app's card, field and button styles with dark-mode borders. The facet panel is hidden when the org has no facet fields.
- **Search page:** results link to the document viewer and record clicks (CTR@k for D-M4). Export downloads are named after the term set.
- **Open (product decision):** facet counts describe the filtered authorized corpus, so they change with filters and facets but not with the query text.

