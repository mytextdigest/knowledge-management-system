# Workstream D: Analytics & Dashboards (Phase 2)

|                       |                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------- |
| **Owner**             | Simran                                                                                |
| **Reviewer**          | Johurul                                                                               |
| **Requirements**      | E28, E29, E30, A5 (RFP §6, Power BI / Tableau). Hosts B's E31 governance metrics as a tab. |
| **Foundations owned** | **F7** unified search service + search events (used by C)                             |
| **Foundations used**  | F1 document access, F2 audit, F3 scheduled jobs, F5 org settings                      |
| **Phase 2 window**    | Mon 2 Nov – Thu 26 Nov 2026 (code-complete), integration to Mon 30 Nov                 |
| **Branch**            | `feature/ekp-ws-d` (one branch for the phase, one PR per milestone; see [PHASE2_OVERVIEW.md](PHASE2_OVERVIEW.md) §3) |
| **Status**            | D-M1 merged to `dev` (PR #34, 2026-11-10). D-M2 merged (PR #37, 2026-11-16). D-M3 and D-M4 outlined, detail each before it starts. |

**Source documents (don't copy from them, link to them):**

- Requirements and acceptance criteria: [KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md](../KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md) (§4.9 E28–E30 and the rules for all dashboards; §5 NFRs)
- Architecture and design: [KMS_EKP_IMPLEMENTATION_SPECIFICATION.md](../KMS_EKP_IMPLEMENTATION_SPECIFICATION.md) (§4 F7; §5.4)
- NYPA's answers: `docs/ekp/Copy of Attachment 5 - Q+A format NYPA Response_updated10.22.26.xlsx` ("Q&A #n")
- Plan, workflow and status board: [EKP_IMPLEMENTATION_PLAN.md](../EKP_IMPLEMENTATION_PLAN.md) · Phase 2 calendar and shared files: [PHASE2_OVERVIEW.md](PHASE2_OVERVIEW.md)

## 1. Scope

| Milestone | Covers (PRS FR numbers) | Due | Demo |
| --- | --- | --- | --- |
| **D-M1** Searches are measured | F7, E29.1, E30.1, E30.3 (raw) | **Fri 6 Nov** | Run searches and chat questions; they appear in Analytics → Search activity, with a no-results list |
| **D-M2** Usage & adoption dashboard | E29.2, E29.3 | **Fri 13 Nov** | All five E29 metrics charted over time, by department and role, exported to CSV |
| **D-M3** Content health dashboard | E28.1–E28.6 | **Fri 20 Nov** | All five health measures plus completeness; a planted broken link is detected; each measure drills through to documents |
| **D-M4** Search quality + Power BI | E30.1–E30.5, A5 | **Thu 26 Nov** | CTR@k, reformulation, dwell, gaps linked to queries; Power BI Desktop loads KMS analytics from the reporting API |

**Out of scope for Phase 2:**

- Governance metrics themselves (E31). B built them (`/org/[orgId]/governance-metrics`, `api/org/[orgId]/governance/metrics`); D only moves the page under the analytics section as a tab.
- Answer confidence and "why this answer" (E10, Workstream F). D reports the answer feedback that already exists (`OrgMessage.feedback`) and the confidence already stored.
- OAuth/token auth for all KMS APIs (S2's "OAuth for APIs" half, Workstream G). The reporting API uses a per-org reporting key (§4.4) until G lands.

## 2. NYPA answers that affect D

| NYPA said | Effect | Q&A # |
| --- | --- | --- |
| Vendors must include **their own performance statistics** (search, AI answers, indexing, sync) in the proposal. | Every `SearchEvent` records `latencyMs` (and time to first answer token for chat). D-M2 adds a "Performance" card: p50/p95 search and answer latency. This produces measured numbers for the proposal and the NYPA demo. | 230 |
| Search and AI answers in **under 10 seconds**; about 2,600 users, 100 concurrent at peak. | Dashboards read pre-aggregated `AnalyticsDaily` rows, never raw events, so they stay fast at this scale. Event logging is fire-and-forget and must not slow search (NFR-4). | 48, 69 |
| M365 G5 GCC tenant. | Power BI is the BI tool to target first (A5); Tableau gets the same CSV/JSON endpoints. | 108 |
| Only SharePoint at launch; Content Server and ServiceNow later. | Every dashboard filters by **source system** from day one, so new connectors appear without dashboard changes. | 66, 209 |
| Duplicates "not believed to be an issue"; staleness reviews must be supported. | E28 duplicates stay a simple count of open flags; recency and staleness get the most space. | 194 |
| The KM team (about 5 people) is the product owner. | Org admins and the KM team see all departments; department admins see their own (PRS §4.9). | 164 |

## 3. Working assumptions

| # | Assumption | Cost if wrong |
| --- | --- | --- |
| DS-1 | A "search" is any query on the search page, the repository search box, or an org chat question. All go through F7 and log one `SearchEvent` with `kind` = `search` \| `repository` \| `chat`. | None; `kind` lets us split them. |
| DS-2 | Nightly roll-up (F3 job) is fresh enough for dashboards; "today" is computed live from raw events. | Lower the job interval. |
| DS-3 | Bounce = a search with no click and no follow-up search or question within 60 s (impl spec §5.4). | Change one constant in F5 settings. |
| DS-4 | Power BI connects through a **Web/JSON or OData-style** read-only endpoint with an org reporting key. | A scheduled CSV export to SharePoint is the fallback. |

## 4. Shared design

### 4.1 F7: one search entry point (`D-3`)

- New `src/lib/search/searchService.js`: `search({ orgId, user, query, filters, facets, kind })` wraps `hybridOrgSearch` (`src/lib/hybridSearch.js`). The search route (`api/org/[orgId]/search`), repository search, org chat retrieval (`api/org/[orgId]/chat`) and recommendations (`src/lib/recommendations.js`) all call it.
- **No ranking change in `D-3`.** A parity test runs a fixed query set through the old and new paths and asserts the same results, same as the F1 parity test in Phase 1.
- It returns `{ results, searchEventId, facets? }`. The UI sends `searchEventId` back with every click.
- C adds term expansion, boost and facets inside it from C-M3. D owns the file; changes from C go through D's review.

### 4.2 Data model (in `P2-1`)

> **Already in the schema (`P2-1`, 2026-10-29).** All Phase 2 models and fields for C, D and E are in `prisma/schema.prisma` and one migration, `20261029070816_ekp_p2_schema`. You don't write a migration for them. Field-level detail and the reasons for each shape: [PHASE2_SCHEMA_CHANGES.md](PHASE2_SCHEMA_CHANGES.md) §5. If you need a change, see that doc's §8.

| Model / field | Key fields | Notes |
| --- | --- | --- |
| `SearchEvent` | `orgId`, `userId?`, `kind` (`search` \| `repository` \| `chat`), `query`, `normalizedQuery`, `filters Json`, `resultCount`, `answerShown`, `confidence`, `latencyMs`, `firstTokenMs`, `departmentId`, `role`, `previousEventId`, `orgMessageId` (unique) | `previousEventId` links a reformulation (same user, within 60 s). `departmentId` and `role` are copied at search time (E29.3). `orgMessageId` links a chat answer so its existing `OrgMessage.feedback` gives E30.2 per query. `userId` is `SetNull` |
| `SearchClick` | `searchEventId`, `documentId?`, `rank`, `chunkRef Json?` (slide or timestamp from E), `dwellSeconds`, `clickedAt` | Dwell reuses the `DocumentInteraction` timer (capped at 1,200 s). `documentId` is `SetNull`, so CTR history survives a purge |
| `AnalyticsDaily` | `orgId`, `date` (`@db.Date`), `metric`, `departmentKey` (default `"all"`), `sourceSystem` (default `"all"`), `value`, `dims Json?`, `computedAt` | Unique (`orgId`, `date`, `metric`, `departmentKey`, `sourceSystem`). Use `"all"`, never NULL, so the nightly roll-up can `upsert` |
| `DocumentLink` | `documentId`, `url`, `urlHash` (sha256 of `url`), `status` (`ok` \| `broken` \| `unknown`), `httpStatus`, `checkedAt`, `firstBrokenAt` | E28.4. Unique (`documentId`, `urlHash`) |
| `ReportingApiKey` | `orgId`, `name`, `keyHash` (unique), `keyPrefix`, `createdById`, `lastUsedAt`, `revokedAt` | §4.4 Power BI key. Looked up by hash per request |
| `Document.contentUpdatedAt` | `DateTime?` (new field, indexed with `orgId`) | E28.1 recency. Set only when content changes (upload, replace, restore, sync), not on every row update. Back-fill script `scripts/ekp/p2/d2-content-updated-at.mjs` (schema doc §5.3) |
| `KnowledgeGap.queryIds` | `String[]` (new field) | E30.4: links gaps to the triggering `SearchEvent`s, keep the latest 50 |

**Privacy:** queries are stored with the user id because E29.3 needs adoption by role and department. Dashboards only show aggregates and query text, never which user searched for what. The raw event table is org-admin only.

### 4.3 Analytics section

- `/org/[orgId]/analytics` with tabs **Usage**, **Content health**, **Search quality**, **Governance** (B's existing page moved in), **Search activity** (raw, org admin).
- APIs under `/api/org/[orgId]/analytics/{usage,health,search-quality,activity,export}`.
- Every API: `resolveOrgRole`; department admins are limited to their departments; guests and members get 403. Every document list and count uses the F1 predicate (NFR-1).
- Common filters on every tab: department, source system, date range. Every number links to the items behind it. CSV export on every widget (PRS §4.9).
- No chart library is installed today. Pick one in `D-1` (Recharts is the usual choice for React) and use it for every tab, with colours from the app theme in light and dark mode.

### 4.4 Reporting API for Power BI (A5)

- `GET /api/reporting/v1/{metrics,searches,documents,health}` returning flat JSON (and `?format=csv`), paginated, date-filtered.
- Auth: an org **reporting key** created in Settings → Integrations → Power BI (stored hashed, shown once, revocable, audit-logged `config.changed`). Read-only. Scoped to the org; returns aggregates and document metadata only, no document content.
- A setup guide `docs/ekp/phase2/POWER_BI_SETUP.md`: Power BI Desktop → Get data → Web, headers, refresh schedule, a starter `.pbix` layout description.

## 5. Milestones

Each milestone ends with a PR from `feature/ekp-ws-d` into `dev`, opened one working day before the due date, and a demo on `dev` at the weekly meeting.

### D-M1 Searches are measured (due Fri 6 Nov)

- **Build:** `D-2` schema: already done in `P2-1` (§4.2). `D-3` F7 search service + parity test. `D-4` event logging: `SearchEvent` per search and chat question (with latency), `SearchClick` with rank and dwell, reformulation link. `D-5` analytics section shell with the Search activity tab (recent searches, no-results list with frequency, top queries) and the Governance tab (B's page moved, old URL redirects).
- **Edge cases:** logging must never fail a search (catch and log); empty or whitespace queries aren't logged; a chat follow-up is a new event linked to the previous one; a guest's searches are logged but guests can't open analytics.
- **Demo script:** (1) As a member, run three searches (one with no results) and ask one chat question, then open a result. (2) As org admin, open Analytics → Search activity: all four events, the click with its rank, the no-results query in its list, latencies shown. (3) As a member, `/analytics` is refused.
- **Acceptance:** E29.1 holds for search, repository and chat; E30.1 list correct; parity test passes.

### D-M2 Usage & adoption dashboard (due Fri 13 Nov)

- **Build:** `D-6` F3 job `analytics.rollup` (nightly, plus "run now") computing daily metrics into `AnalyticsDaily`; idempotent per day. `D-7` Usage tab: searches and questions over time, active users, CTR, time-to-answer, top queries, bounce rate, by department and role; Performance card (p50/p95 latency, Q&A #230); CSV export.
- **Demo script:** (1) Load a seeded week of synthetic events for NGI. (2) Show the five E29 metrics over the week; filter to Engineering; values change. (3) Export CSV. (4) Show the Performance card with measured latencies.
- **Acceptance:** PRS E29 acceptance; a fixture test checks each metric against hand-computed values.

### D-M3 Content health dashboard (due Fri 20 Nov)

- **Build:** `D-8` F3 job `links.check`: extract URLs from document text into `DocumentLink`, check with HEAD (GET fallback) and a 10 s timeout, rate-limited per host; synced items whose source was deleted (SharePoint 404, from the sync) count as broken. `D-9` Content health tab: recency (age buckets, stale count from B's `staleSince`), ownership coverage (B's `ownerId`), review status (current/due/overdue from B's review policies), broken links, duplicates (open `DocumentDuplicate` flags), metadata completeness (B's required fields); each measure drills through to the document list. Replaces the old health panel's role; confidence, conflicts and gaps stay as a section.
- **Demo script:** (1) Plant a document containing a dead URL and run `links.check`. (2) Open Content health: the broken link shows; click through to the document. (3) Filter to one department as its department admin; other departments are not visible.
- **Acceptance:** PRS E28 acceptance; counts match seeded data; department admin scoping verified.

### D-M4 Search quality + Power BI (due Thu 26 Nov)

- **Build:** `D-10` Search quality tab: no-results queries with frequency, CTR@1/3/10, reformulation rate, dwell on clicked results, share of low-confidence answers, answer feedback from `OrgMessage.feedback`; gap scan becomes an F3 job that fills `KnowledgeGap.queryIds`, and each gap links to its queries. `D-13` offline evaluation set + runner (`scripts/ekp/search-eval/`), built with Sandeep and **due Fri 20 Nov** because C-M3 needs it (E30.5). `D-11` reporting API + reporting key + Power BI setup guide. `D-12` permission tests for every analytics and reporting endpoint (member, guest, department admin of another department, revoked key).
- **Demo script:** (1) Search quality tab: a planted no-result query, CTR@k and reformulation rate for the seeded week. (2) Open a knowledge gap; it lists the questions that created it. (3) In Power BI Desktop, connect with the reporting key and load daily metrics.
- **Acceptance:** PRS E30 acceptance; A5 "done when" (exportable to Power BI with a documented setup).

## 6. Open questions

| # | Question | Default until decided |
| --- | --- | --- |
| DQ-1 | Should repository browsing (no query, filters only) count as a search for CTR? | No; only queries with text count |
| DQ-2 | Retention for raw `SearchEvent` rows? NYPA has no retention schedule for knowledge (Q&A #181), but this is usage data. | Keep 13 months raw, aggregates forever; setting in F5 |
| DQ-3 | Does NYPA want Power BI connected to KMS directly, or a dataset pushed into their tenant? | Pull (reporting API); push is after award |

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
| `D-1` | Finalize this document (shared design + D-M1), reviewed by Johurul | `DONE` | Simran | — | #34 | 2026-11-02 | 2026-11-10 |
| `D-2` | D-M1 · Schema: `SearchEvent`, `SearchClick`, `AnalyticsDaily`, `DocumentLink`, `ReportingApiKey`, `Document.contentUpdatedAt`, `KnowledgeGap.queryIds` | `DONE` | Johurul | — | `P2-1` (`20261029070816_ekp_p2_schema`) | 2026-10-29 | 2026-10-29 |
| `D-3` | D-M1 · F7 `searchService` used by search, repository, chat and recommendations; parity test | `DONE` | Simran | `D-1` | #34 | 2026-11-02 | 2026-11-10 |
| `D-4` | D-M1 · Search/question/click/dwell logging with latency and reformulation link | `DONE` | Simran | `D-2`, `D-3` | #34 | 2026-11-02 | 2026-11-10 |
| `D-5` | D-M1 · Analytics section shell; Search activity tab (no-results, top queries); Governance tab moved in | `DONE` | Simran | `D-4` | #34 | 2026-11-02 | 2026-11-10 |
| `D-M1` | **Milestone PR + demo: Searches are measured** (due Fri 6 Nov) | `DONE` | Simran | `D-3`–`D-5` | #34 | 2026-11-02 | 2026-11-10 |
| `D-6` | D-M2 · F3 job `analytics.rollup` into `AnalyticsDaily` (idempotent) | `DONE` | Simran | `D-M1` | #37 | 2026-11-12 | 2026-11-16 |
| `D-7` | D-M2 · Usage tab: five E29 metrics, by department/role, Performance card, CSV | `DONE` | Simran | `D-6` | #37 | 2026-11-12 | 2026-11-16 |
| `D-M2` | **Milestone PR + demo: Usage & adoption dashboard** (due Fri 13 Nov) | `DONE` | Simran | `D-6`, `D-7` | #37 | 2026-11-12 | 2026-11-16 |
| `D-8` | D-M3 · F3 job `links.check` + `DocumentLink`; deleted SharePoint sources count as broken | `IN_PROGRESS` | Simran | `D-M2` | | | |
| `D-9` | D-M3 · Content health tab (incl. setting `Document.contentUpdatedAt` in upload/replace/restore/sync + back-fill script): recency, ownership, review status, broken links, duplicates, completeness, drill-through | `IN_PROGRESS` | Simran | `D-8` | | | |
| `D-13` | D-M3 · Offline search evaluation set + runner (with Sandeep, needed by `C-11`) | `IN_PROGRESS` | Simran + Sandeep | `D-3` | | | |
| `D-M3` | **Milestone PR + demo: Content health dashboard** (due Fri 20 Nov) | `IN_PROGRESS` | Simran | `D-8`, `D-9`, `D-13` | | | |
| `D-10` | D-M4 · Search quality tab: CTR@k, reformulation, dwell, low-confidence share, feedback; gaps linked to queries | `TODO` | Simran | `D-M3` | | | |
| `D-11` | D-M4 · Reporting API + org reporting key + `POWER_BI_SETUP.md` (A5) | `TODO` | Simran | `D-6` | | | |
| `D-12` | D-M4 · Permission tests for all analytics and reporting endpoints | `TODO` | Simran | `D-10`, `D-11` | | | |
| `D-M4` | **Milestone PR + demo: Search quality + Power BI** (due Thu 26 Nov) | `TODO` | Simran | `D-10`–`D-12` | | | |
| `D-14` | Update RTM for E28, E29, E30, A5; join `P2-INT` cross-testing (27–30 Nov) | `TODO` | Simran | `D-M4` | | | |

## 8. Implementation notes

Add a dated note when a task changes the design (e.g. `2026-11-04 · D-3: chat retrieval now goes through searchService`).

- `2026-11-10 · D-M1 review (Johurul):` Fixed in PR #34 before merge. Recommendations call `searchService` but had dropped its results (E6 regression). `SearchEvent.departmentId` and `role` were never written, so department admins and the department filter saw nothing; they are now the searcher's org role and primary department (the department they last worked in if they still belong to it, otherwise their oldest membership). Recommendation seed queries are no longer logged (DS-1: only `search`, `repository`, `chat`).
- `2026-11-10 · D-5:` The analytics section is a tab bar (`src/components/analytics/AnalyticsTabs.jsx`) shared by `/analytics` (Search activity) and `/governance-metrics` (Governance, super admins only). The Governance page keeps its URL as a tab, so no redirect is needed. The department filter lists only departments the viewer may report on (`filters.permittedDepartmentIds`).
- `2026-11-10 · D-4 (moved):` Clicks are recorded from repository search results (Preview and View). There is no separate search page in the UI; `POST /api/org/[orgId]/search` returns `searchEventId` for API callers. **Moved to D-M2:** clicks on chat citations, dwell time (`SearchClick.dwellSeconds`), and making event logging fire-and-forget (today it awaits two parallel lookups and one insert). **Moved to D-M4 (E30.2):** linking chat events to `orgMessageId`.
- `2026-11-10 · D-3:` The parity test is static (it checks that every caller delegates to the unchanged retrieval functions with the same parameters). A runtime parity run on the NGI org is still to do before D-M2.
- `2026-11-16 · D-M2 review (Johurul):` Fixed in PR #37 before merge. Time to answer (one of the five E29 metrics) was missing: chat now records `SearchEvent.firstTokenMs` (request start to first answer token) and links the answer (`orgMessageId`, `answerShown`, `confidence`); for a search it is query to first result click. Bounce follows DS-3 (no click and no follow-up search or question by the same user within 60 s, across midnight too); it had counted only "no click". Click-through and bounce are over searches only; questions have time to answer instead. The dashboard read every raw event into memory; it now reads the daily series from `AnalyticsDaily` (today, and past days the roll-up hasn't covered, are computed live and the page says how many), and period figures that can't be summed (distinct users, p50/p95, breakdowns, top queries) are SQL aggregates. The Usage page is a tab (`/analytics/usage`) with department and role dropdowns, four charts, an adoption-by-department-and-role table, a Performance card (retrieval and first-answer-word p50/p95, time to answer p95) and CSV export. The job is `analytics.rollup` (was `analytics.usage-daily`); it replaces each of the last 3 UTC days in one transaction. Removed two stray README files and fixed mis-encoded `—`/`·` on the Search activity page.
- `2026-11-16 · D-6 (AnalyticsDaily layout):` one row per (date, department or `all`, metric) with `sourceSystem = all`. Additive counts (`events`, `searches`, `questions`, `clickedSearches`, `bouncedSearches`, `timeToAnswerCount`/`SumMs`, `latencyCount`/`SumMs`) can be summed over days and departments, and rates are derived from them; `activeUsers` and the p50/p95 rows are per day only. `dims.byRole` holds the same metric per searcher role, which is how the role filter works without a role column in the unique key. Departments with no activity on a day have no rows. Run-now/back-fill: `node scripts/ekp/p2/d6-analytics-rollup.mjs --org <id> [--days 90] [--apply]`.
- `2026-11-16 · D-4 items moved from D-M1, now done:` event logging is fire-and-forget (the id is generated up front, the insert runs after the response through Next.js `after()`); chat citation clicks are recorded with their rank among the answer's document citations and the locator as `chunkRef`; dwell time: a repository result opened in the document viewer adds its visible reading time to `SearchClick.dwellSeconds` (capped at 1,200 s; short visits count here, unlike the 15 s floor for `DocumentInteraction`). Chat citations open a side panel, so they have no dwell yet.
- `2026-11-16 · D-M2 demo data:` `node scripts/ekp/p2/d7-seed-usage-week.mjs --org <id> [--apply | --remove]` adds a deterministic week of searches, questions and clicks by the org's real members (marked `filters.synthetic = "d-m2-demo"`), then rolls the days up; `--remove` takes them out again.

- `2026-11-18 · D-M3 implementation candidate:` Added bounded link-check job, content-health API/UI and offline evaluation runner. Automated tests and reviewer acceptance remain outstanding; no shared database migration executed. Link checks intentionally do not follow redirects and block internal targets.

- `2026-11-23 · D-M3 review corrections (in progress):` Health defaults to full accessible history, required metadata comes from `metadata.requiredFields`, CSV values use formula-safe escaping, and source deletion events mark SharePoint external URLs broken. Link checks validate each redirect hop before fetching, skip authenticated source URLs and limit work per run. Shared D-13 fixture contains 30 short documents, SKOS terms and 25 stable-key queries; the evaluation runner calls the authenticated F7 search endpoint. **Real nDCG@10 and 500-document throughput figures remain pending a seeded environment.**
- `2026-11-25 · D-M3 review fixes (Johurul):`
  - `contentUpdatedAt` is now also set by the ServiceNow sync and the SharePoint large-file path, so every ingest route sets it. The back-fill covers older rows.
  - Content health page: the header weight, section headings and Knowledge health cards now match the Usage tab, including dark mode. The scope reads "whole organization" or "departments you manage" instead of the raw value.
  - `scripts/ekp/search-eval/fixture.json` (the old two-case placeholder) is removed. The runner now also reports nDCG@10 per query kind: `label` is the control, while `synonym` and `narrower_synonym` show what the ontology adds.
  - **Shared fixture rebuilt with C** (same files on both branches; see the C tracker note of the same date). For the D-M3 demo it now has two fixture departments for the department-admin step, due and overdue review records, two stale documents, two documents missing owner and category, the planted dead link (`m3-002`) and a working link (`m3-001`), and a near-duplicate (`m3-030` of `m3-010`). A new test in `d-m3.test.mjs` checks the fixture: 20–30 queries, every expected document exists, and no synonym appears in any document.
  - **Demo, on any org:** `node scripts/ekp/p2/m3-seed-corpus.mjs --org <id> --apply`. Wait for the worker, then run `links.check` (Settings → Scheduled jobs → Run now) and open Analytics → Content health. `--remove` takes everything out again.


**2026-11-27 · D-M4 candidate:** Search quality, linked gap job and reporting API/key UI implemented for review. E30/A5 remain partial pending authenticated role isolation, seeded metric verification and Power BI Desktop refresh. D-14 final RTM re-score and P2-INT pending. No schema changes.

Candidate limitations: source-system filtering requires recorded sourceSystem telemetry (existing F7 does not populate it); historical events are excluded when a source is selected. Existing org health endpoint is restricted to super admins to prevent cross-department disclosure. Raw activity rows are hidden from department admins. D-12 currently has mocked/static checks, not full authenticated endpoint tests. Search quality uses live aggregates, not daily rollups; scale testing pending. Scheduled gap snapshot retains legacy unlinked gaps. Reporting lastUsedAt updates on successful reads.

### D-M4 corrective validation notes
Repository filters now submit search text explicitly (Enter or Search); historical partial-query telemetry is retained, not rewritten. Search-quality cards offer paginated query-level aggregate drill-through with CSV per page. Department choices are restricted to the authorized scope. Source selection still excludes historical events without explicit source metadata; mixed-source attribution and daily source rollups remain unresolved. Full authenticated role matrix, seeded positive metrics, scheduled gap execution, Power BI connection, scale testing and P2-INT/RTM sign-off remain pending.

### D-M4 review fixes (2026-12-03)

- **Source filter now has data:** searches record `filters.sourceSystem` from either the repository's `sourceProvider` option or the knowledge search page's `filters.sourceProvider` (C-M4), limited to `manual`, `sharepoint`, `servicenow` (`sourceSystemOf` in `quality.mjs`). Events from before this change still have no source, so the tab explains that when a source is picked.
- **Duplicate gaps:** the legacy script keeps unlinked gap rows and the `analytics.gap-scan` job keeps linked ones. The health endpoint now keeps the highest-scoring row per topic (`dedupeGaps`).
- **UI consistency:** the Search quality tab now uses the Content health tab's controls, metric cards (percent and seconds units, selected state), query tables, pagination buttons and expandable gap list. The Power BI card moved below the connectors and matches their card style (status pills, last-used date, one-time key banner, copy feedback). The repository Search button is a primary button.
- **`POWER_BI_SETUP.md` rewritten:** parameters, a paging Power Query, dataset columns, Service refresh steps and troubleshooting.
- **D-12:** added a static guard that every analytics, health, reporting-key and reporting route checks the session and role or the reporting key. The live role matrix (member, guest, other-department admin, revoked key) and a Power BI Desktop connection are still to run on the M3 fixture org.
