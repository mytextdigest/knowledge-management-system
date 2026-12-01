# Workstream F1: Answer Trust & Landing Page (Phase 3)

| | |
|---|---|
| **Owner** | Johurul |
| **Reviewer** | Sandeep |
| **Requirements** | **E10** confidence scores and explainability · **E1** customizable landing page (+ RFP §6 A7 branding) |
| **Foundations used** | F1 document access, F2 audit, F4 notifications (none new), F5 org settings, F7 search service |
| **Window** | Thu 3 Dec (after the carry-over) – Mon 14 Dec 2026, integration to Sat 19 Dec |
| **Branch** | `feature/ekp-ws-f1`, one PR per milestone (see [PHASE3_OVERVIEW.md](PHASE3_OVERVIEW.md) §6) |
| **Status** | Planned 2026-12-01 |

**Source documents:** [KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md](../KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md) (§4.1 E1, §4.3 E10) · [EKP_IMPLEMENTATION_PLAN.md](../EKP_IMPLEMENTATION_PLAN.md) (Workstream F) · NYPA Q&A #70, #130, #153 (portal look and feel), #110 (NYPA and Canals content together), #195 (human review, trust in AI output)

## 1. Scope

| Milestone | Covers | Due | Demo |
|---|---|---|---|
| **F1-M1** Answers you can trust | E10.1, E10.2, E10.3, E10.4 | **Tue 8 Dec** | An answer shows "Confidence 82%". *Why this answer* lists each source with match strength and flags a stale source. A vague question shows a low-confidence banner with next steps. Feedback shows up in the E30 tab. |
| **F1-M2** NYPA's front door | E1.1, E1.2, E1.3, E1.4 (E1.5 stretch) | **Mon 14 Dec** | An admin changes the welcome text, featured items, quick links, widgets, logo and colours in Org Settings, and every user sees the change at once. A featured document the member can't open isn't shown to them. |

**Out of scope:** a SharePoint or Teams-hosted portal (NYPA accepts either, Q&A #130, #153; KMS's own landing page is the answer for the demo). Sitecore (not part of NYPA's ecosystem, Q&A #70). Per-entity content isolation between NYPA and Canals (not required, Q&A #110).

## 2. Today

| Area | What exists | Where |
|---|---|---|
| Confidence | `computeConfidence(chunks)` returns high/medium/low from the average vector distance of the top 5 chunks (keyword hits count as a strong match) | `src/app/api/org/[orgId]/chat/route.js` |
| Stored per answer | `OrgMessage.confidence` (band), `sources` (JSON), `feedback` | `prisma/schema.prisma` |
| Stale flag | `mayBeOutdated` is passed on cited chunks (B-19) | chat route |
| Conflicts | Conflict detection (Rank feature) flags documents that disagree | existing conflicts code and health panel |
| Experts | Chat loads suggested experts for a query | `src/app/(app)/org/[orgId]/chat/page.jsx` |
| Feedback → quality | D-M4 (#45) reads `OrgMessage.feedback` for E30 | carry-over |
| Org home | `/org/[orgId]` redirects to the user's last department | `src/app/(app)/org/[orgId]/page.jsx` |
| Branding | None. The app uses fixed Tailwind colours and the KMS logo. | — |

## 3. Design

### 3.1 E10: confidence and explanation (F1-M1)

**Confidence score (E10.1).** A number from 0 to 100, computed from retrieval signals the chat route already has. No extra model call.

| Signal | Weight (default) | Source |
|---|---|---|
| Match strength of the top cited chunks (1 − vector distance; a keyword hit counts at least 0.85) | 0.5 | retrieval |
| Agreement: how many distinct documents support the answer (1 → 0.3, 2 → 0.7, 3+ → 1.0) | 0.25 | cited sources |
| Freshness: share of cited sources that aren't stale or superseded | 0.15 | `mayBeOutdated`, `supersededById` |
| No conflict among cited sources | 0.10 | conflict detection |

- Bands: **High ≥ 75**, **Medium 50–74**, **Low < 50**. Weights and band edges live in F5 setting `answers.confidence` (admin-editable, audited).
- `OrgMessage.confidenceScore` stores the number. The old `confidence` band is still written, so existing screens and D's E30 low-confidence share keep working.
- **No answer from documents** (nothing retrieved): no score; the existing "I only search documents you have access to" text stays.
- The method is documented in a *How is this calculated?* pop-over in the panel and in this document. NYPA asked for the method to be documented (E10.1).

**Why this answer (E10.2).** A collapsible panel under each answer, built from `OrgMessage.explanation` (JSON, saved with the message so it doesn't change later):

```json
{ "score": 82, "band": "high", "method": "v1",
  "signals": { "match": 0.88, "agreement": 1.0, "freshness": 1.0, "noConflict": 1.0 },
  "sources": [ { "documentId": "…", "title": "…", "sourceSystem": "sharepoint",
                 "match": 0.91, "matchedBy": ["semantic", "keyword", "term"],
                 "location": "slide 7", "lastUpdated": "2026-10-02",
                 "flags": ["may_be_outdated"] } ],
  "conflicts": [ { "documentIds": ["…", "…"], "summary": "…" } ] }
```

- Each source row shows: the title (linked, opening at the slide or timestamp), source system badge, a match-strength bar with a percentage, what matched it (keyword, semantic, taxonomy term, graph), last updated, and flags (*May be outdated*, *Replaced by a newer document*).
- A conflict line appears when two cited sources disagree, linking both.
- **Permissions:** the explanation lists only sources the asker can open. It's built after F1 filtering, from the same chunks the answer used.

**Low confidence (E10.3).** When the band is Low, an amber banner shows above the answer: *Low confidence: the documents found only partly match your question.* It offers next steps:
- *Rephrase*: suggested narrower questions (from the existing follow-up generator).
- *Ask an expert*: the suggested experts already loaded for the query.
- *Report a knowledge gap*: creates or updates a `KnowledgeGap` with the query, which feeds the E30 gap list.

**Feedback (E10.4).** Helpful / Not helpful buttons on every answer (`OrgMessage.feedback` exists; check that the UI is shown on every answer). *Not helpful* asks for an optional reason (wrong, incomplete, outdated, not relevant). Feedback is visible in the E30 search quality tab from #45.

### 3.2 E1: landing page and branding (F1-M2)

**Landing page (E1.1).** `/org/[orgId]` becomes the landing page for everyone, instead of redirecting to the last department. The sidebar gets **Home** at the top. Departments stay one click away.

**Admin configuration (E1.2).** In **Org Settings → Landing page** (super admin; dept admin read-only). It's stored in F5 key `landing.config` (validated JSON, audited `config.changed` with before/after):

| Block | Settings |
|---|---|
| Header | Title, welcome text (Markdown, 2,000 characters) |
| Featured content | Ordered list of up to 12 items: document, topic or taxonomy term, or external link; optional caption |
| Quick links | Up to 12: label, URL, icon from a fixed set |
| Announcements | Up to 5: title, text, optional end date (hidden after it) |
| Widgets | Each on/off with an order: **Search box**, **Recommendations** (E6), **Trending topics**, **Recently published**, **Announcements**, **My Tasks**, **My Home** (F2-M3) |

- **Preview as member** shows the page as a chosen member would see it, before saving.
- Changes show for all users on their next page load. No deployment.

**Branding (E1.3, A7).** **Org Settings → Branding**:
- Logo: PNG or JPG up to 1 MB, stored in S3 under `branding/{orgId}/logo`. No SVG, to avoid script injection. Shown in the sidebar, sign-in landing and browser tab.
- Primary and accent colours, applied through CSS variables set in the app layout, so buttons, links, active menu items and headers follow them in light and dark mode.
- On save the colours are checked against WCAG AA contrast with white and dark text. If they fail, the admin sees a warning and a suggested adjusted shade.
- Stored in F5 key `branding`.

**Permissions (E1.4).** Featured documents and topics are resolved on the server through F1 for the viewing user. Items they can't open are left out silently (no "restricted" placeholder that reveals a title). Widgets call the same permission-aware APIs as their full pages.

**Department variants (E1.5, should, stretch).** `landing.variants` keyed by department ID overrides the header, featured content and announcements. A user sees the variant of their primary department, with a switcher if they belong to more than one. Built only if F1-M2's must-have items are done by Fri 11 Dec.

## 4. Milestones

### F1-M1 Answers you can trust (due Tue 8 Dec)

- **Build:** `F1-2` confidence score + F5 setting + store score and explanation. `F1-3` *Why this answer* panel (Org Chat, and project chat if it uses the same answer component). `F1-4` low-confidence banner and next steps (rephrase, experts, report gap). `F1-5` feedback reasons and a check that every answer has the buttons. `F1-6` test cases in the workbook.
- **Edge cases:** an answer citing only one chunk; a keyword-only answer; a source deleted or made inaccessible after the answer (the panel shows "no longer available" and no title); old messages with no explanation (band only, no panel); a recording citation (opens at the timestamp).
- **Demo script:**
  1. Ask "How often must grounding clusters be inspected?": High, a score above 75, slide 7 in the panel.
  2. Mark that deck *May be outdated* (stale scan), ask again: freshness drops and the flag shows.
  3. Ask something vague ("tell me about the thing from last year"): a Low banner with expert suggestions and *Report a knowledge gap*.
  4. Click Not helpful → Outdated; open Analytics → Search quality: the feedback is counted.
- **Acceptance (PRS E10):** for any answer a user sees its confidence and can expand an explanation listing the sources and their match strength; low-confidence answers are flagged with next steps; feedback reaches E30. Automated tests for the score function (fixtures for each band) and for the explanation never including an inaccessible source.

### F1-M2 NYPA's front door (due Mon 14 Dec)

- **Build:** `F1-7` landing page route + widgets (reusing existing APIs). `F1-8` Org Settings → Landing page editor with preview. `F1-9` Branding (logo upload, colours, CSS variables, contrast check). `F1-10` F1-filtered featured items. `F1-11` (stretch) department variants. `F1-12` test cases in the workbook.
- **Edge cases:** a featured document that is later deleted, archived or superseded (hidden, or replaced by the newer one for superseded); a member of no department; a broken quick-link URL (validated as http/https on save); a huge logo (refused with a clear message); dark mode with a light primary colour.
- **Demo script:**
  1. As super admin open Org Settings → Landing page: set the title "NYPA Knowledge Hub", welcome text, three featured items (one in Finance), two quick links, turn on Recommendations and Announcements.
  2. Branding: upload a logo and set the primary colour; the whole app follows.
  3. As a member (Engineering only), open Home: the Finance featured item isn't there.
- **Acceptance (PRS E1):** an org admin changes welcome text, featured items, quick links, widgets and logo in settings, and all users see the change without a deployment; a member without access to a featured document doesn't see it.

## 5. Open questions

| # | Question | Who | Default until decided |
|---|---|---|---|
| FQ-1 | Do we show the numeric score to all users, or only the band, with the number in the panel? | Johurul + Tanzeela (demo) | Band chip with the number ("High · 82%") on every answer |
| FQ-2 | Should *Report a knowledge gap* notify a KM admin? | Team | No; it appears in the E30 gap list |
| FQ-3 | Does NYPA want separate NYPA and Canals landing variants in the demo? | Tanzeela (demo brief) | No; one landing page; E1.5 is a stretch |

## 6. Task tracker

| Task ID | Milestone · Title | Status | Depends on | PR | Started | Completed |
|---|---|---|---|---|---|---|
| `F1-1` | Review this document (Sandeep) | `TODO` | — | | | |
| `F1-2` | M1 · Confidence score, F5 `answers.confidence`, store `confidenceScore` + `explanation` | `TODO` | `P3-1` | | | |
| `F1-3` | M1 · *Why this answer* panel | `TODO` | `F1-2` | | | |
| `F1-4` | M1 · Low-confidence banner and next steps | `TODO` | `F1-2` | | | |
| `F1-5` | M1 · Feedback reasons; buttons on every answer | `TODO` | — | | | |
| `F1-6` | M1 · Test cases (E10) added to the workbook | `TODO` | `F1-3` | | | |
| `F1-M1` | **Milestone PR + demo: Answers you can trust** (Tue 8 Dec) | `TODO` | `F1-2`–`F1-6` | | | |
| `F1-7` | M2 · Landing page route and widgets | `TODO` | `F1-M1` | | | |
| `F1-8` | M2 · Landing page editor + preview as member | `TODO` | `F1-7` | | | |
| `F1-9` | M2 · Branding: logo, colours, contrast check | `TODO` | — | | | |
| `F1-10` | M2 · Permission filtering of featured items | `TODO` | `F1-7` | | | |
| `F1-11` | M2 · (stretch) Department variants (E1.5) | `TODO` | `F1-8` | | | |
| `F1-12` | M2 · Test cases (E1) added to the workbook | `TODO` | `F1-8` | | | |
| `F1-M2` | **Milestone PR + demo: NYPA's front door** (Mon 14 Dec) | `TODO` | `F1-7`–`F1-10`, `F1-12` | | | |
| `F1-13` | Update RTM for E1 and E10; join `P3-INT` | `TODO` | `F1-M2` | | | |

## 7. Implementation notes

Add a dated note when a task changes the design.
