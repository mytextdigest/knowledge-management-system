# Workstream F1: Answer Trust & Landing Page (Phase 3)

| | |
|---|---|
| **Owner** | Johurul |
| **Reviewer** | Sandeep |
| **Requirements** | **E10** confidence scores and explainability · **E1** customizable landing page (+ RFP §6 A7 branding) |
| **Foundations used** | F1 document access, F2 audit, F4 notifications (none new), F5 org settings, F7 search service |
| **Window** | Thu 3 Dec (after the carry-over) – Mon 14 Dec 2026, integration to Sat 19 Dec |
| **Branch** | `feature/ekp-ws-f1`, one PR per milestone (see [PHASE3_OVERVIEW.md](PHASE3_OVERVIEW.md) §6) |
| **Status** | Planned 2026-12-01 · F1-M1 merged to `dev` (PR #48, 2026-12-09) · F1-M2 merged to `dev` (PR #51, 2026-12-17) |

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
| Match strength of the best cited passage: calibrated vector similarity, or most of the question's distinctive words in the passage (0.85). See §7, 2026-12-09. | 0.5 | retrieval |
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

**Branding (E1.3, A7).** **Org Settings → Organization** (below the organization name; was a separate Branding tab until 17 Dec):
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
| `F1-2` | M1 · Confidence score, F5 `answers.confidence`, store `confidenceScore` + `explanation` | `DONE` | `P3-1` | #48 | 2026-12-09 | 2026-12-09 |
| `F1-3` | M1 · *Why this answer* panel | `DONE` | `F1-2` | #48 | 2026-12-09 | 2026-12-09 |
| `F1-4` | M1 · Low-confidence banner and next steps | `DONE` | `F1-2` | #48 | 2026-12-09 | 2026-12-09 |
| `F1-5` | M1 · Feedback reasons; buttons on every answer | `DONE` | — | #48 | 2026-12-09 | 2026-12-09 |
| `F1-6` | M1 · Test cases (E10) added to the workbook | `DONE` | `F1-3` | #48 | 2026-12-09 | 2026-12-09 |
| `F1-M1` | **Milestone PR + demo: Answers you can trust** (Tue 8 Dec) | `DONE` (merged Wed 9 Dec, a day after the due date) | `F1-2`–`F1-6` | #48 | 2026-12-09 | 2026-12-09 |
| `F1-7` | M2 · Landing page route and widgets | `DONE` | `F1-M1` | #51 | 2026-12-15 | 2026-12-15 |
| `F1-8` | M2 · Landing page editor + preview as member | `DONE` | `F1-7` | #51 | 2026-12-15 | 2026-12-15 |
| `F1-9` | M2 · Branding: logo, colours, contrast check | `DONE` | — | #51 | 2026-12-15 | 2026-12-17 |
| `F1-10` | M2 · Permission filtering of featured items | `DONE` | `F1-7` | #51 | 2026-12-15 | 2026-12-15 |
| `F1-11` | M2 · (stretch) Department variants (E1.5) | `DEFERRED` (not started; the must-haves weren't done by Fri 11 Dec, FQ-3 default is one landing page) | `F1-8` | | | |
| `F1-12` | M2 · Test cases (E1) added to the workbook | `DONE` | `F1-8` | #51 | 2026-12-15 | 2026-12-17 |
| `F1-M2` | **Milestone PR + demo: NYPA's front door** (Mon 14 Dec) | `DONE` (merged Thu 17 Dec, three days after the due date; demo on dev not given yet) | `F1-7`–`F1-10`, `F1-12` | #51 | 2026-12-15 | 2026-12-17 |
| `F1-13` | Update RTM for E1 and E10; join `P3-INT` | `IN PROGRESS` (RTM E1 and E10 updated 2026-12-17; `P3-INT` not joined yet) | `F1-M2` | | 2026-12-17 | |

## 7. Implementation notes

Add a dated note when a task changes the design.

**2026-12-09 · F1-M1 built (F1-2 to F1-6).**

- **Where:** scoring is pure code in `src/lib/answers/confidence.mjs` (method `v1`, unit-tested). The database side (cited-document dates, conflicts, permission re-check of saved answers, rephrase suggestions) is in `src/lib/answers/explain.js`. The chat route computes the score and explanation from the same F1-filtered chunks and citations the answer uses, sends them in the stream's `meta` event and saves them on `OrgMessage.confidenceScore` / `explanation`. The old band is still written to `OrgMessage.confidence` and `SearchEvent.confidence`, so E30's low-confidence share keeps working.
- **Match signal changed from the design (calibrated on real data).** A read-only run over a dev org showed that keyword search gives almost every passage a keyword score above 0 (common words), so "a keyword hit counts at least 0.85" made every answer score 93, including vague and off-topic questions. Raw `1 − distance` was also compressed: a passage that answers the question sits at about 0.5–0.75 similarity, an unrelated one at 0.15–0.3. The implemented match is now the **best cited passage's** match, the higher of:
  - **meaning:** vector similarity calibrated so 0.2 or less is 0 and 0.6 or more is 1;
  - **words:** the share of the question's distinctive words (stop words, "how long/often" words and vague time words removed; codes such as TX-4471-B kept) found in the passage or its title. 75% or more counts 0.85; less counts 0.6 × the share.
  
  Using the best passage, not an average of the top ones, stops other slides of the same deck from diluting a precise answer. How many sources back the answer up is the agreement signal's job, and its 1 → 0.3 mapping limits a single-source answer to 83. Results after the change: specific questions 83–98 (High), the demo's grounding question 83 (High) from the one deck, vague or off-topic questions 32–40 (Low). Re-check with `scripts/ekp/p3/f1-confidence-calibrate.mjs` on the NYPA Demo org (DP-2).
- **Saved settings:** each explanation stores the weights and bands it was scored with, so the *How is this calculated?* pop-up shows the values that applied to that answer.
- **Feedback reasons (E10.4)** are stored on `OrgMessage.explanation.feedbackReason`, not in `OrgMessage.feedback`. `feedback` stays `up` / `down` because search ranking (`hybridSearch.js`) and recommendations read those values. E30 (Analytics → Search quality) now shows *Not helpful: reasons*, and the CSV export has `feedback-reason:*` rows.
- **Report a knowledge gap (E10.3)** adds the answer's query to `KnowledgeGap` (new row, or +3 on an existing row for the same topic, linked to the answer's `SearchEvent`), marks the answer as reported (only once per answer) and writes audit event `knowledge_gap.reported`. The gap-scan job rebuilds linked gaps from search events; a Low answer is one of the events it reads, so the reported query stays in the list.
- **Rephrase (E10.3):** there was no follow-up generator to reuse. A Low answer makes one small `gpt-4o-mini` call (in parallel with the answer) for up to 3 narrower questions, saved on the explanation. The score itself uses no model call.
- **Permissions (E10.2):** the explanation is built only from cited documents. When a saved conversation is reopened, citations and panel rows for documents the user can no longer open (deleted, archived, access removed) show as *No longer available* without a title, and conflict lines naming them are dropped.
- **Project chat** uses a different answer component and isn't changed in F1-M1.
- **Conflict shortlist widened (found in local E2E).** The deck and the bulletin say 18 vs 12 months but their chunks sit at cosine distance 0.277, outside the old 0.22 shortlist, so no conflict was raised and the answer scored 93. `worker/detectConflicts.js` now uses `CONFLICT_CANDIDATE_DISTANCE = 0.35`; gpt-4o-mini verification (confidence ≥ 0.7) still decides. The EC2 worker runs it from 2026-12-09.
- **Merged:** PR #48 into `dev` on 2026-12-09 (merge `c788e5e`); the EC2 worker was pulled and restarted the same day.
- **Test cases:** E10-01 to E10-08 are in the workbook (generator `docs/ekp/qa/build/tests_data.py`). New test file `grounding-cluster-bulletin.txt` (says 12 months, against the deck's 18) drives the conflict case.

**2026-12-15 · F1-M2 built (F1-7 to F1-10, F1-12; F1-11 deferred).**

- **Home (E1.1):** `/org/[orgId]` now renders the landing page instead of redirecting to the last department. **Home** is the first item in the sidebar; departments stay in the sidebar. `lastDepartmentId` is still kept (search uses it).
- **Settings (E1.2, E1.3):** F5 keys `landing.config` (`src/lib/landing/config.mjs`) and `branding` (`src/lib/branding/colors.mjs`), both validated and audited as `config.changed` through `setSetting`. They are marked `ownTab` in the registry, so the Governance tab no longer lists them as raw JSON and its PATCH refuses them; they are edited in **Org Settings → Landing page** (super admin; dept admin read-only) and **Org Settings → Branding** (super admin). `getSetting(…, { fresh: true })` skips the 60-second cache for these two, so a change shows on the next page load whichever server instance serves it.
- **APIs:** `GET /api/org/[orgId]/landing` (the page as the viewer sees it; `?edit=1` the saved config with labels; `?pick=` the featured-item finder), `POST` (preview an unsaved config as a chosen member), `PUT` (save). `GET/PATCH /api/org/[orgId]/branding`; `GET/POST/DELETE /api/org/[orgId]/branding/logo`.
- **Permissions (E1.4):** featured documents and topics are resolved in `src/lib/landing/resolve.js` with `searchAccessSql` (the retrieval policy of search and chat), so only published, non-deleted documents the viewer may open appear; a topic needs at least one such document. A superseded document is replaced by its newest successor if the viewer can open it, otherwise hidden. Taxonomy terms show if active in the org (merged terms follow the merge). Recently published and Trending topics use the same access SQL; Recommendations and My Tasks call their existing APIs. Read-only dry run on Nous Meeting: the super admin sees the featured Finance document, an employee outside Finance doesn't, with no trace of its title.
- **Widgets:** Search box, Recommendations, Trending topics, Recently published, Announcements, My Tasks. **My Home (F2-M3) is not a widget yet:** add it when F2-M3 merges. Trending here means most documents (that the viewer can open) added in the last 90 days, then most overall; it doesn't use topic snapshots, which can be empty in a new org. The search box and topic links open Knowledge Search with `?q=`, which the search page now runs on arrival.
- **Branding:** the org layout injects the brand palette (50–900 around the chosen colour, which becomes 600) as `--primary-*` variables for `:root` and `.dark`, so every `primary-*` class follows it. Hard-coded `blue-*` classes (e.g. parts of Org Settings) don't change. The accent colour is used by the Home header stripe. The contrast check tests white text on the colour and the colour on the dark background against WCAG AA 4.5:1 and suggests the closest passing shade; a failing colour can still be saved, with the warning. Logo: PNG or JPG up to 1 MB, type checked from the file's bytes (SVG refused), stored at `branding/{orgId}/logo` in S3 and served to members through a signed-URL redirect. It shows in the sidebar, the Home header and the browser tab (org pages). The sign-in page has no org yet, so it keeps the KMS logo.
- **Tests:** `scripts/ekp/p3/f1-m2.test.mjs` (11 tests: config limits and URL checks, announcements expiry, featured filtering with no title leak, superseded and duplicate handling, contrast, palette, CSS from validated values only, logo type sniffing). Workbook: E1-01 to E1-13 with new files `test-logo.png`, `test-logo-too-big.png`, `test-logo.svg` (generic test images, not NYPA's logo).

**2026-12-17 · Branding modes and AI colour schemes (asked for by Johurul, beyond the original F1-9).**

- **Three modes in Org Settings → Branding.** *Default* switches the app back to the built-in KMS look; the saved logo and colours are kept (`branding.mode` = `default`), so *Switch back to my custom branding* restores them. *Manual* is the logo upload and colour pickers. *AI suggestions* is new (below). Values saved before modes existed count as `custom`.
- **Text colour** (`branding.text`) joins primary and accent. It applies in light mode only, to `--foreground` and to headings inside the main content area (not the sidebar); dark mode keeps light text. It is checked at 4.5:1 on white.
- **AI suggestions** (`src/lib/branding/suggest.js`, `POST /api/org/[orgId]/branding/suggest`, super admin): the admin uploads a logo (or uses the saved one); the browser measures the logo's main colours and sends them with the image; one `gpt-4o-mini` call on the **org's own OpenAI key** returns four schemes (closest to the logo, calm, high contrast, complementary), each with primary, accent and text colours. Every scheme goes through `normalizeScheme`: a primary or text colour under 4.5:1 and an accent under 3:1 on white (WCAG 1.4.11) are replaced by the closest passing shade and listed as *adjusted*. Nothing is saved until the admin clicks *Apply* (which uploads the logo if new and saves the colours, audited) or *Fine-tune in Manual*. Without an org API key the tab links to Org Settings → API key.
- **Checked:** a real call with the NGI org's key on `test-logo.png` returned four schemes in about 4 s; one had a white accent, which is why the 3:1 accent rule was added. Tests: `f1-m2.test.mjs` now has 15 (modes, text colour, scheme clean-up, the AI call with a fake client). Workbook: E1-14 (revert to default and back), E1-15 (AI suggestions).

**2026-12-17 · General and Branding merged into one Organization tab.** The General tab only held the org name, and both tabs are super-admin only, so Org Settings now has one **Organization** tab (still `?tab=general`; `?tab=branding` opens it too): the organization name, then the branding modes. The branding previews show the org's real name. Landing page and API Key stay separate tabs (dept admins can read Landing page; the API key is a secret). Test cases now say *Org Settings → Organization → Branding*.

**2026-12-17 · Manual mode detects colours from the logo, without AI.** Uploading a logo in *Manual* (or clicking *Detect colours* for the saved one) measures the logo's main colours in the browser and builds a scheme with `schemeFromPalette` (`colors.mjs`): primary = the most common clearly coloured shade; accent = the next colour at least 30° of hue away (or a lighter shade of primary); text = primary's hue darkened to near black. It goes through the same `normalizeScheme` WCAG checks as the AI schemes and is only applied when the admin clicks *Use these colours* and saves. For the saved logo the browser reads it from `GET …/branding/logo?inline=1` (same origin), since a canvas can't read the S3 signed URL. Test case E1-16.

**2026-12-17 · Org Settings uses a grouped side menu.** With nine sections the tab bar wrapped at 100% and broke at 125% zoom. Org Settings now has a side menu in four groups: *Organization* (Organization, Landing page), *People* (Members, Departments), *Connections* (API key, Integrations), *Administration* (Governance, Scheduled jobs, Audit log). Labels never wrap; on narrow screens it becomes a dropdown. The selected item uses the brand colour. Groups with nothing a role can see are hidden. Section ids (`?tab=…`) are unchanged.

**2026-12-17 · Merged, and "Landing page" is called "Home page" in the app.** F1-M2 merged as PR #51 (merge `02de076`) after the Vercel preview builds passed. In the app the sidebar says **Home** and the settings section is now **Home page** (was "Landing page"), so users see one name for one page. Requirements and these docs keep "landing page", the RFP's word for E1. The section id stays `?tab=landing`. Test cases say *Org Settings → Home page*.

