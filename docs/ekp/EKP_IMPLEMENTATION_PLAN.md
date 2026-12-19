# EKP Implementation Plan: Closing the NYPA RFP Requirements

**Team:** Johurul (lead and reviewer) · Sandeep · Simran
**Created:** 2026-10-09
**Source of requirements:** NYPA RFP Q26-7821RJM §2.1 (identical to RFI §3.1) and §6. Current status is in `docs/NYPA_RFP_Q26-7821_KMS_GAP_ANALYSIS.md`.

---

## 1. The Goal

NYPA's RFP lists **32 requirements** for an Enterprise Knowledge Platform (EKP). To win, KMS has to meet all 32.

| Today | Status |
|---|---|
| ✅ Met | 8 |
| 🟡 Partial | 18 |
| ❌ Gap | 6 |

**Our goal: take KMS from 8 / 32 to 32 / 32.** We also need to meet NYPA's new architecture and security guidelines (RFP §6), starting with the ones a reviewer will check first (single sign-on, audit trail, encryption, environments).

**Key dates**

| Date | Event | What it means for us |
|---|---|---|
| 14 Oct | Questions to NYPA due | Some requirements wait on NYPA's answers (marked ❓ below) |
| 19 Oct | NYPA answers | Update affected requirement docs that week |
| **4 Nov** | **Proposal due** (moved from 28 Oct; NYPA Q&A #82) | Phase 1 (Workstreams A and B) in progress |
| ~Nov | Demo, within 2 weeks of shortlisting | Phase 1 complete; show Phase 1 plus whatever Phase 2 has merged |
| Q1 2027 | Project start | Later phases continue |

---

## 2. The Phases

### 2.1 Phases from the readiness deck (for reference)

| Phase | Theme | Workstreams |
|---|---|---|
| 1 | Remove the biggest risks | A (M365 & connectors, single sign-on) + the audit-trail part of B |
| 2 | Enterprise governance & insight | B (rest), C (taxonomy), D (analytics) |
| 3 | Breadth & polish | E (content coverage), F (personalization) |

### 2.2 Current plan

**Phase 1 = Workstream A + Workstream B.** These cover the RFP's only mandatory requirement (SharePoint), Microsoft sign-in, and the governance and audit-trail gaps a reviewer will check first.

| Phase | Workstream | Requirements | Owner |
|---|---|---|---|
| **1** | **A**: M365 & connectors (+ Microsoft single sign-on) | E2, E12, E32, S2 | **Johurul** |
| **1** | **B**: Governance & lifecycle | E19, E21, E22, E23, E24, E25, E26, E31 | **Sandeep & Simran** (B has the most requirements) |
| **2** | **C**: Taxonomy & semantic layer | E3, E4, E15, E16 | **Sandeep** |
| **2** | **D**: Analytics & dashboards | E28, E29, E30, A5 | **Simran** |
| **2** | **E (part 1): PowerPoint and video** | E11.1, E11.3, E11.4–E11.7 (PPTX, MP4/MP3, VTT transcripts, large files, video segments) | **Johurul** |
| **2** | **E (part 2): images, previews, templates** | E11.2, E13, E14 | **Johurul** |
| **2** | Phase 1 carry-over in E | `A-23` SharePoint managed metadata (E16.5), `A-16` SAML 2.0 (S2) | **Johurul** |
| Later | F: Personalization & experience | E1, E5, E7, E10, A7 | TBD (decided at end of Phase 2) |
| Later | G: Platform & security (RFP §6) | A1–A8, S1, S3–S9 (S2 SAML is in E as `A-16`) | TBD (decided at end of Phase 2) |

- **Workstream G is new.** It covers the RFP §6 architecture and security guidelines, which weren't in the RFI or the deck.
- **Single sign-on (S2) moved into Workstream A,** because SharePoint permissions need users mapped to Microsoft identities.
- **Sandeep and Simran agree how to split B between them** when they write the B requirements doc (see §6).
- **PowerPoint and video are Phase 2** (decided 2026-10-23). NYPA's in-scope content is mostly PPT, PDF and MP4 with VTT transcripts (NYPA Q&A #44, #132, #185), and KMS can't extract text from PPT or video today. Phase 1 stays A + B. Phase 2 starts with E part 1 as soon as Phase 1 is merged.
- **Phase 2 = C + D + E (both parts)**, 2 Nov – 30 Nov 2026 (decided 2026-10-29 at the end of Phase 1). Owners: C Sandeep, D Simran, E Johurul. Workstream documents, milestones (each one a demoable PR into `dev` with a due date) and the branch approach are in `docs/ekp/phase2/` ([PHASE2_OVERVIEW.md](phase2/PHASE2_OVERVIEW.md)).
- **Phase 1 is complete (3 Nov 2026).** WS-A and WS-B are merged; the WS-B gaps found in the audit were closed on `dev` (2 Nov: approval workflows end to end, role-based approvers and department/category coverage, ownership defaults, purge job, stale rules, review UI; 3 Nov: delete/restore, supersede and AI-summary badge in the UI). Cross-testing (`A-19`) and the WS-B end-to-end tests (`B-21`) passed: the automated route suites (`npm run ekp:b:e2e`), a worker smoke test on the dev queue (`scripts/ekp/worker-smoke.mjs`, which found and fixed a chunking failure) and a manual run on EC2. RTM updated (`B-22`, `A-20`). `A-16` and `A-23` moved to Workstream E (`E-12`, `E-3`); Content Server (`A-18`) waits for NYPA.
- **Order and owners for F and G are decided at the end of Phase 2.**

---

## 3. Requirement Definitions

How to read each entry:
- **RFP:** the exact requirement text. This is what NYPA will score.
- **Done when:** the acceptance criteria. A requirement is only ✅ when every bullet is true and demonstrable.
- **Today:** what already exists and where.
- **Open:** decisions the owner must make in their requirements doc, and ❓ items waiting on NYPA's answers.

The owner details these entries in their workstream document under `docs/ekp/phase1/` (see §4 Workflow). **Expand, don't shrink:** keep every "Done when" bullet. You can add bullets but not drop them without team agreement.

### Workstream A: M365 & Connectors (Johurul)

> **Suggested order:** Microsoft single sign-on (S2) → SharePoint per-file permissions and scheduled sync (E2) → site pages (E12) → deep links (E32) → Content Server and ServiceNow connectors (E2). The last item depends on NYPA's answers about versions and access ❓. If the answers come late, it's the part of A most likely to slip past Phase 1.

**E2: Unified search across SharePoint (mandatory), Content Server, ServiceNow, respecting original permissions** 🟡
- **Done when:**
  - A SharePoint file a user can't open in SharePoint never appears in their search results, chat answers or citations. Permissions are read per file/item from Microsoft Graph, not per site.
  - Permission changes in SharePoint are reflected in KMS within the sync interval.
  - SharePoint sync runs on a schedule (configurable interval), not only via "Sync Now".
  - Content Server and ServiceNow each have a connector on the existing connector base, with search results merged into the same index and permissions enforced ❓.
- **Today:** Graph connector with Sites.Selected, delta sync, sync-run history (`src/lib/msGraph.js`, `src/lib/connectors/`). Access is mapped site → KMS department.
- **Open:** how to model per-item permissions (ACL table vs. principal list on `Document`). How KMS users map to Entra identities (depends on S2). ❓ Content Server version and API, ServiceNow modules.

**E12: Supports site pages, wikis and knowledge articles within connected systems** ❌
- **Done when:** SharePoint site pages and ServiceNow KB articles are ingested, searchable, citable in chat, and show the correct source type and a link back to the source.
- **Today:** only drive files are synced. Folders and pages are skipped.
- **Open:** page HTML-to-text extraction. Which page libraries to include.

**E32: Integrates with M365 for single source of truth storage** 🟡
- **Done when:**
  - Every SharePoint-sourced document shows a "Open in SharePoint" deep link, and SharePoint stays the master copy (KMS keeps only what it needs to index).
  - Users sign in with their Microsoft account (S2).
- **Today:** files are downloaded and stored in S3.
- **Open:** whether to keep a cached copy for preview. Tag write-back to SharePoint (nice-to-have, links to C).

### Workstream B: Governance & Lifecycle (Sandeep & Simran)

**E19: At content ingest, generates brief description, with human-in-the-loop review** 🟡
- **Done when:** AI summaries start as "pending review". A reviewer (dept_admin/owner) can edit, approve or regenerate. The approval and editor are recorded.
- **Today:** summary generated in the worker (`worker/summarize.js`), regenerate route exists. No review state.

**E21: Minimum metadata completeness thresholds before publishing** 🟡
- **Done when:** an admin can set required fields (e.g. category, department, owner, summary approved). Publishing is blocked with a clear message listing missing fields.
- **Today:** only a classification-confidence gate (`worker/classify.js`).

**E22: Publishing workflows (submission → review → approval → publish) with configurable stages and role-based approvers** 🟡
- **Done when:**
  - An admin can define stages and which role approves each stage, per department.
  - Authors submit. Approvers are notified and approve or reject with a comment.
  - Every transition is audit-logged. An author can never approve their own document.
- **Today:** fixed state machine in `src/app/api/documents/[id]/lifecycle/route.js`.
- **Rule:** follow the existing team rule that publish gates require a reviewer, never just the author.

**E23: Decommission workflows (archive/retire, supersede, delete with audit trail)** 🟡
- **Done when:**
  - Archive, retire and delete all write `AuditLog` entries (who, what, when, before/after).
  - A document can be marked "superseded by" another, and search shows only the latest by default.
  - Replacing a file keeps the previous version (version history).
- **Today:** archive/retire states exist. `logAudit()` is only called for org and department events. Replace overwrites.
- **Do first:** audit logging, since every other B feature writes audit events.

**E24: Configurable ownership and stewardship assignment** 🟡
- **Done when:** every document has an owner and optional steward. Admins can reassign in bulk. Ownership coverage is reportable (feeds E28).
- **Today:** implicit (uploader, department admin).

**E25: Configurable review/validation workflows** ❌
- **Done when:** admins can configure periodic re-validation (e.g. every 12 months, by category). Due reviews land in the owner's queue. Outcomes (still valid / update / retire) are recorded.
- **Today:** review flows exist only for classification and decisions, fixed in code.
- **Open:** build E22 and E25 on one shared workflow engine.

**E26: Stale content detection and automated review triggers** 🟡
- **Done when:** stale detection runs on a schedule. Stale documents automatically trigger a review task for the owner (E25), with a notification.
- **Today:** manual script `scripts/task-8/flag-stale-documents.mjs`.

**E31: Governance metrics: review/validation compliance** ❌
- **Done when:** a dashboard shows the % of documents reviewed on time, overdue reviews, average approval time, and documents missing owners, filterable by department.
- **Depends on:** E22, E24, E25. Can start as a simple admin view and move into the Workstream D dashboards later.

### Workstream C: Taxonomy & Semantic Layer (Sandeep, Phase 2)

**E15: Supports managed metadata fields, including hierarchical terms and synonyms** ❌
- **Done when:**
  - Admins can create, edit, nest and retire terms, and add synonyms.
  - Documents are tagged with terms (auto-classification uses the term set instead of the hard-coded 7 categories).
  - Searching a synonym finds documents tagged with the main term.
- **Today:** `CATEGORY_TAXONOMY` constant in `worker/classify.js`. Flat auto-discovered topics.
- **Open:** data model (term sets, terms, parent, synonyms). Migration of existing categories into the new model. Seeding from auto-discovered topics.

**E16: Integrates with NYPA/Canals' current taxonomy/ontology tool** ❌
- **Done when:** KMS imports (and re-syncs) NYPA's controlled vocabulary into the E15 model, with a documented mapping.
- **Today:** none. ❓ Which tool NYPA uses (asked 14 Oct). Design a generic import (SKOS/CSV) first.

**E3: Semantic/hybrid search combining keyword and ontology-driven results** 🟡
- **Done when:** search ranking boosts documents tagged with the query's matching terms, their synonyms and related terms, and this is measurably better on a test query set.
- **Today:** vector + BM25 + LLM expansion + graph expansion (`src/lib/hybridSearch.js`).
- **Depends on:** E15.

**E4: Faceted navigation based on taxonomy/ontology** 🟡
- **Done when:** search results and the repository show facets from the term hierarchy (expand/collapse, with counts), combinable with existing filters.
- **Today:** flat filters (`RepositoryFilters.jsx`). No facets on search results.

### Workstream D: Analytics & Dashboards (Simran, Phase 2)

**E28: Content health dashboard (recency, ownership coverage, review status, broken links, duplicates)** 🟡
- **Done when:** admins see one dashboard with all five measures, filterable by department, and each measure links through to the affected documents.
- **Today:** health panel with confidence, conflicts and gaps (`src/app/api/org/[orgId]/health/route.js`).

**E29: Usage & adoption dashboard (searches, click-through rates, time-to-answer, top queries, bounce rate)** 🟡
- **Done when:** all five metrics are tracked and charted over time, per department.
- **Today:** `ChatAuditLog` and `DocumentInteraction` capture raw signals. Searches aren't logged.

**E30: Search quality metrics (precision/recall proxies, "no-results" queries, dwell time)** 🟡
- **Done when:** no-result queries are listed, CTR@k and dwell are tracked, and knowledge gaps link to the queries that caused them.
- **Today:** knowledge-gap detection from chat. Dwell is recorded.

**A5: Integration with Tableau or Power BI** 🟡 (built; validation deferred until after award)
- **Done when:** analytics data is exportable to Power BI (a read-only reporting API or scheduled dataset export), with a documented setup.
- **Today (D-M4, PR #45):** read-only reporting API (`/api/reporting/v1/{metrics,searches,documents,health}`, JSON or CSV), revocable organization reporting keys under Settings → Integrations, and `phase2/POWER_BI_SETUP.md`. Not yet connected to Power BI.
- **Decision (2026-12-04):** we keep the code, and validate the Power BI connection together with NYPA after award, not before.
- **Why we defer it:**
  - **Licences.** Power BI Desktop is free, but it runs only on Windows and builds reports on one machine. Sharing reports and refreshing them in shared workspaces, the way an organization uses Power BI, needs a paid Power BI licence (Pro, about US$14 per user per month; Premium Per User; or a Fabric capacity). NGI has Microsoft 365 Business Basic, which does not include Power BI Pro. Its work account can get the free Power BI (Fabric Free) licence, which works only in a personal workspace, and a 30-day Pro trial. That is enough for a short technical smoke test, not for an organization-style setup, which would mean buying Pro licences for a test only.
  - **NYPA's own environment.** NYPA's Microsoft 365 is GCC, so they would use Power BI for US Government (GCC), not the commercial Power BI we could test against. A test in our own tenant would not prove that the connection works in theirs.
  - **Design choices that are NYPA's to make.** Our proposal leaves these to NYPA's analytics and architecture teams:
    - **BI tool:** Power BI or Tableau.
    - **Hosting:** where KMS runs. If KMS is inside NYPA's network, Power BI needs NYPA's on-premises data gateway to reach it.
    - **Sign-in:** whether a KMS reporting key is acceptable, or reports must sign in with NYPA's Entra ID accounts. Entra sign-in would need an app registration in NYPA's tenant and an API change on our side.
    - **Data:** which fields and datasets, and how often to refresh.

    The connection method may change with these answers, so testing it now could mean doing it twice.
- **What we can show before award:** create a reporting key and download a dataset as CSV or JSON. The data opens in any spreadsheet or BI tool, which shows that KMS analytics can be pulled out. The Power BI connection itself is validated with NYPA after award.

### Workstream E: Content Coverage (Johurul, Phase 2)

**E11: Supports documents, PPTs, PDFs, videos, images, etc.** ✅
- **Done when:** PPTX, images (OCR + caption) and video (transcribed) are ingested, searchable and citable, with the timestamp for video.
- **Today:** PDF (+OCR), DOCX, XLSX/XLS/CSV, TXT (`worker/index.js`). PPTX, MP4, MP3 and VTT produce no text.
- **Phase 2 (PowerPoint and video), in this order:**
  1. **PPTX:** slide text and speaker notes, one chunk per slide, cited as "slide N" (E11.1).
  2. **VTT and Word transcripts:** timestamped text, linked to their recording when both exist (E11.5). NYPA says transcripts usually reach SharePoint as VTT or Word files, and we may work from them instead of transcribing (Q&A #18).
  3. **Video and audio:** use the transcript when there is one, otherwise transcribe. Citations link to the timestamp (E11.3). Topic segments with start and end times are NYPA's accepted form of segmentation (E11.7, Q&A #18).
  4. **Large files:** stream up to 8 GB; never load a whole video into memory (E11.6, Q&A #188). This replaces Phase 1's size guard (`A-24`).
- **Part 2 (also Phase 2):** images (OCR + caption, E11.2), previews and thumbnails (E13), templates (E14). See `phase2/WS_E_CONTENT_COVERAGE.md`.
- **Status (27 Nov 2026):** all of E11 is on `dev`: PPTX in E-M1 (#36), recordings, transcripts and transcription in E-M2/E-M3 (#39), images (OCR + AI description) in E-M4 (#43).
- **NYPA volumes:** ~1,500 SharePoint files (mostly PPT, PDF, MP4); ~300 hours of recordings today, +120 hours a year (Q&A #62, #132).

**E13: Indexing and previews of common file types, thumbnails for visual content** ✅
- **Done when:** repository and search cards show thumbnails for PDFs, slides and images. Images and video preview in-app.
- **Status (27 Nov 2026):** done in E-M4 (#43): thumbnails for PDF, PPTX, image and video (SharePoint's own for no-copy files); in-app preview of PDF, slides, images, video and audio.

**E14: Configurable templates for common knowledge asset types** ✅
- **Done when:** admins define templates (e.g. How-To, FAQ, SOP) with sections and required fields. Users create content from a template, and it enters the E22 publishing workflow.
- **Status (27 Nov 2026):** done in E-M4 (#43): versioned templates (starter How-To, FAQ, SOP, Key Takeaways), a Markdown editor, drafts through the E22 workflow, assets keep their template version.
- **Depends on:** E22.

### Workstream F: Personalization & Experience (owner TBD)

**E1: Landing page customizable to reflect NYPA/Canals organization and context** ✅
- **Done when:** admins configure the landing page (welcome text, featured content, quick links, widgets) without code. Pairs with A7 branding (logo, colours).
- **Status (17 Dec 2026):** done in F1-M2 (#51). Every user opens **Home** (shown in the app as Home / Org Settings → Home page): title, Markdown welcome, up to 12 featured documents, topics, terms or links (each member sees only what they can open), quick links, announcements and widgets, with preview as any member. Branding (A7) in Org Settings → Organization: logo, primary, accent and text colours with WCAG AA checks, a Default mode to revert, colours detected from the logo, and AI-suggested schemes on the org's own OpenAI key. E1.5 department variants deferred. Testers run E1-01 to E1-16 in TC-5. See `phase3/WS_F1_EXPLAINABILITY_LANDING.md`.

**E5: Role-based discovery, personalized homepages, topic hubs, saved searches, watchlists** 🟡
- **Done when:** users can save searches, follow topics or documents (watchlist) and get notified of changes, and have a personal home showing their watchlist, recommendations and recent items. Topic hubs exist per term/topic.
- **Status (17 Dec 2026):** F2-M1 merged (#47); F2-M2 (#49) and F2-M3 (#50) under corrective review. E5 acceptance cases are in the canonical workbook. Shared database deployment and live F2-16 acceptance remain pending.

**E7: Natural-language answers alongside traditional search results** ✅ (UX alignment)
- **Done when:** the search results page shows an AI answer box with citations above the result list.

**E10: Confidence scores and explainability for AI-generated answers** ✅
- **Done when:** each answer shows a numeric confidence, plus a "why this answer" panel (which sources, how strongly they matched, any conflicts).
- **Status (9 Dec 2026):** done in F1-M1 (#48). Each chat answer shows a 0–100 confidence (match, agreement, freshness, no-conflict; weights and bands set per org in `answers.confidence`) and a *Why this answer* panel listing each cited source with its match strength and any stale or conflicting source. Low answers show next steps (rephrase, ask an expert, report a knowledge gap). *Not helpful* takes a reason, and the reasons show in E30. See `phase3/WS_F1_EXPLAINABILITY_LANDING.md`. Testers run E10-01 to E10-08 in TC-3.

### Workstream G: Platform & Security, RFP §6 (owner TBD)

| # | Done when | Phase |
|---|---|---|
| **S2** single sign-on | Users sign in with Entra ID via SAML 2.0/OIDC. APIs accept OAuth/token auth. | 1 (OIDC, Workstream A, done) · 2 (SAML, `A-16` as `E-12` in Workstream E, done in #40). API OAuth/token auth not started. |
| **S5** encryption | The org API key is encrypted with `src/lib/crypto.js`. Encryption at rest and in transit is documented. | TBD |
| **S7** no caching | All authenticated pages and APIs return `Cache-Control: no-store`. | TBD |
| **A2** test before prod | Separate Dev/Test and Production environments with a documented promotion process. | TBD |
| **A8** HA/DR | Backup/restore runbook tested. Multi-region DR design documented. | TBD |
| **S4** tenancy | Single-tenant deployment option documented and tested. NIST 800-53 control mapping drafted. | TBD |
| **S6** assurance | Third-party penetration test booked and passed ❓ | TBD |
| **S8** TLS | Production host enforces TLS 1.2+. | TBD |
| **S9** US data | AI processing runs on a US-region service (e.g. Azure OpenAI) ❓ | TBD |
| **A1** configurable | Thresholds, category/term sets and workflow rules editable in admin settings (partly delivered by B in Phase 1, the rest by C). | 1 + TBD |
| **S1** data export | Admin bulk export (documents + metadata) and data-model documentation. | TBD |

### Already met: keep them working

E6 recommendations, E8 cited and permission-aware answers, E9 follow-ups, E17 graph-enriched discovery, E18 drag-and-drop upload, E20 auto-tagging with review, E27 duplicate detection.
**Any PR touching these areas must not break them.** Run the relevant existing `npm run task*:test` suites before opening the PR.

---

## 4. Team Workflow

### 4.1 Lifecycle of every requirement

```
1. Write requirements doc  →  2. Review (1 day max)  →  3. Tracker  →  4. Build on a branch
→  5. Self-test against "Done when"  →  6. PR + review  →  7. Merge to dev  →  8. Update status
```

1. **Write the workstream document.** One document per workstream, in `docs/ekp/phase1/` for Phase 1 (`WS_A_M365_CONNECTORS.md`, `WS_B_GOVERNANCE_LIFECYCLE.md`). It links to the product requirements and implementation specifications instead of copying them, and holds: scope (E-numbers and FR numbers), working assumptions, the shared design for the workstream, one short section per package (design, edge cases, open questions, acceptance tests), cross-workstream dependencies and the tracker. Every "Done when" bullet appears in a package's acceptance tests. Package sections are detailed just before each package starts, not all up front.
2. **Review before coding.** Johurul plus one teammate review the shared design and the first package within 1 working day, then each later package section before it starts. Agree on the data model and any shared-file changes here, not in the PR.
3. **Use the tracker.** The tracker is the last section of the workstream document (Task ID, Status TODO/IN_PROGRESS/REVIEW/DONE/BLOCKED, Depends On, PR, Tests). Task IDs: `A-1`, `B-3`, …
4. **Build on a branch.** Branch off the latest `dev` as `feature/ekp-<workstream>-<short-name>` (e.g. `feature/ekp-b-audit-log`). Keep PRs small, one FR or a few related tasks each. Don't hold a whole workstream in one PR.
5. **Self-test.** Walk through every Acceptance Criteria bullet. Add or extend `node --test` tests. Verify data changes with read-only Prisma queries. Check RBAC: a member and a guest must not see or do what they shouldn't.
6. **Open a PR into `dev`.**
   - Reviewers: Johurul reviews Simran's and Sandeep's PRs. Simran or Sandeep reviews Johurul's.
   - The PR description lists the E-numbers and FRs covered, how it was tested, and any schema changes.
7. **Merge.** If two PRs touch the same files, the first to land merges first and the other rebases.
8. **Update status.**
   - Mark the tracker task DONE.
   - When every "Done when" bullet of a requirement is met, update its status in the RTM table (§5).

### 4.2 Ownership and shared files

- Work inside your workstream's files. If you need a file outside your zone, post in the team channel **before** editing it.
- These files are shared. Changes to them must be announced and agreed in the requirements review:

| Shared file | Why it's sensitive |
|---|---|
| `prisma/schema.prisma` | Everyone's data model. A and B both add fields to `Document` in Phase 1, so coordinate. One migration per PR. Announce new models and fields. |
| `worker/index.js` | Single ingestion pipeline: summaries (B, E19) and later file types (E) and classification (C) |
| `src/lib/auth.js`, `middleware.js` | Login and routing: Workstream A (single sign-on). Others ask Johurul first. |
| `src/lib/hybridSearch.js` | Search ranking: A adds per-file permission filtering. Later C and D change ranking and logging. |
| `src/app/api/documents/[id]/lifecycle/route.js` | Workstream B (Sandeep & Simran) |
| `src/lib/auditLog.js` | Workstream B defines the audit event format. Everyone uses it. |

### 4.3 Database rules (mandatory)

- **Never run `prisma migrate reset`.** Never accept a reset prompt from `migrate dev`.
- **Never pass the live `DATABASE_URL` as `--shadow-database-url`.** It wipes the database.
- Create migrations with `prisma migrate diff --from-url <db> --to-schema-datamodel prisma/schema.prisma --script` and apply them with `prisma migrate deploy`.
- Unset any stray `DATABASE_URL` in your shell before running prisma commands, so you use the one in `.env`.

### 4.4 Cross-cutting rules for every feature

- **RBAC:** every new API resolves the user's org role and department access, the same way existing routes do (`resolveOrgRole`, `canManageDepartment`). Guests are read-only.
- **Audit:** every state change (publish, approve, delete, reassign, config change) calls `logAudit()`.
- **Configurable, not hard-coded:** NYPA wants to configure the product themselves (RFP §6 A1). New thresholds, lists and rules go in admin settings, not constants.
- **Reviewer gates:** publishing or approving always requires a reviewer role, never only authorship.

### 4.5 Communication cadence

| When | What |
|---|---|
| Daily (async) | What I did, what I'm doing, blockers, any shared-file changes coming |
| Weekly (30 min) | Walk the RTM (§5). Re-plan if a phase is slipping. Demo merged work to each other. |
| End of each phase | Re-score the 32 requirements and update the gap analysis doc |
| When NYPA answers (19 Oct) | Update every ❓ item within 2 days |

---

## 5. Requirements Traceability Matrix (RTM)

The single status board. **Update it in the same PR that completes a requirement.**

| # | Requirement (short) | WS | Owner | Phase | Status |
|---|---|---|---|---|---|
| E1 | Customizable landing page | F | Johurul | 3 | ✅ Home landing page, admin-configured content and widgets, permission-filtered featured items, branding (A7) in F1-M2 (#51); E1.5 variants deferred |
| E2 | Unified search across SharePoint/Content Server/ServiceNow, permission-aware | A | Johurul | 1 | 🟡 SharePoint + ServiceNow ✅; Content Server after award (`A-18`) |
| E3 | Hybrid + ontology search | C | Sandeep | 2 | 🟡 C-M4 weight validation/reset wiring tested; live ranking and nDCG pending |
| E4 | Taxonomy facets | C | Sandeep | 2 | 🟡 C-M4 full corpus and pre-retrieval filters implemented; authenticated parity pending |
| E5 | Personal home, saved searches, watchlists | F | Sandeep | 3 | 🟡 F2-M1 merged (#47); F2-M2 (#49) and F2-M3 (#50) in review. Saved searches, watch notifications, term/topic hubs, My Feed and landing widget implemented; E5-01 to E5-27 documented in QA workbook. Live F2-16 acceptance and migration deployment pending. |
| E6 | Recommendations & trending | — | — | — | ✅ |
| E7 | NL answers alongside results | F | TBD | TBD | ✅ (UX polish) |
| E8 | Cited, permission-aware answers | — | — | — | ✅ |
| E9 | Follow-up questions | — | — | — | ✅ |
| E10 | Confidence & explainability | F | Johurul | 3 | ✅ numeric confidence, *Why this answer* panel, low-confidence next steps, feedback reasons in F1-M1 (#48) |
| E11 | PPT, images, video | E | Johurul | 2 (part 1: PPTX, video, VTT · part 2: images) | ✅ PPTX (E11.1) + format allow-list (E11.4) ✅ in E-M1; recordings streamed (E11.6), VTT/Teams Word transcripts with timestamp citations and player (E11.5), transcription when there is no transcript (E11.3) and chapters (E11.7) ✅ in E-M2/E-M3; images (E11.2, OCR + AI description) ✅ in E-M4 (#43) |
| E12 | Site pages, wikis, KB articles | A | Johurul | 1 | ✅ |
| E13 | Previews & thumbnails | E | Johurul | 2 | ✅ thumbnails (PDF, PPTX, image, video) and in-app previews in E-M4 (#43) |
| E14 | Asset templates | E | Johurul | 2 | ✅ versioned templates, editor, E22 publishing in E-M4 (#43) |
| E15 | Managed metadata (hierarchy, synonyms) | C | Sandeep | 2 | 🟡 Implementation evidence in WS-C; live classification/merge/audit acceptance pending |
| E16 | NYPA taxonomy-tool integration | C | Sandeep (E16.5 capture: Johurul, `A-23`) | 2 | ❌ SharePoint tags captured (`A-23`, E-M1); term mapping is C-M2; C-M4 TTL/CSV parser tests pass; tenant acceptance pending |
| E17 | Graph-enriched search/navigation/chat | — | — | — | ✅ |
| E18 | Drag-and-drop upload | — | — | — | ✅ |
| E19 | Summary with human review | B | Sandeep & Simran | 1 | ✅ |
| E20 | Auto-tagging with human review | — | — | — | ✅ |
| E21 | Metadata completeness before publish | B | Sandeep & Simran | 1 | ✅ |
| E22 | Configurable publishing workflow | B | Sandeep & Simran | 1 | ✅ (task SLA/escalation: later) |
| E23 | Archive/retire/supersede/delete + audit | B | Sandeep & Simran | 1 | ✅ |
| E24 | Ownership & stewardship | B | Sandeep & Simran | 1 | ✅ |
| E25 | Configurable review workflows | B | Sandeep & Simran | 1 | ✅ |
| E26 | Stale detection + review triggers | B | Sandeep & Simran | 1 | ✅ |
| E27 | Duplicate detection | — | — | — | ✅ |
| E28 | Content health dashboard | D | Simran | 2 | 🟡 |
| E29 | Usage & adoption dashboard | D | Simran | 2 | 🟡 |
| E30 | Search quality metrics | D | Simran | 2 | 🟡 |
| E31 | Governance metrics | B | Sandeep & Simran | 1 | ✅ |
| E32 | M365 single source of truth | A | Johurul | 1 | ✅ |

---

## 6. First Week Checklist

| Who | Task |
|---|---|
| All | Kickoff meeting: confirm Phase 1 scope (A + B). Read this doc and the RFP gap analysis. |
| Johurul | Send the NYPA questions (due 14 Oct). Review `phase1/WS_A_M365_CONNECTORS.md`. Start Microsoft single sign-on (S2), since per-file SharePoint permissions depend on it. |
| Sandeep & Simran | Review `phase1/WS_B_GOVERNANCE_LIFECYCLE.md` together and **agree the split of B's 8 requirements** between you (suggested lanes in its §1.1). Define the audit event format first (everyone uses it), then start E23 audit logging. |
| All | By the end of week 1, the shared design and first package of both workstream documents are reviewed, and tracker owners are filled in. |

### Workstream C integration evidence (pending acceptance)
E3: C-M3 merged; measured nDCG and throughput pending. E4: full authorized corpus counts and pre-retrieval filtering implemented; live access parity pending. E15: taxonomy and classification implemented; throughput pending. E16: file import and source mapping merged; real tenant validation remains subject to permissions. No RTM status promoted without acceptance.

**2026-11-27 · D-M4 candidate:** Search quality, linked gap job and reporting API/key UI implemented for review. E30/A5 remain partial pending authenticated role isolation, seeded metric verification and Power BI Desktop refresh. D-14 final RTM re-score and P2-INT pending. No schema changes.
