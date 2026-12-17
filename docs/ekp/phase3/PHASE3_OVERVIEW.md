# EKP Phase 3: Overview

| | |
|---|---|
| **Window** | Tue 1 Dec – Sat 19 Dec 2026 (3 weeks, Mon–Sat) |
| **Theme** | Personal experience and trust: landing page and branding (E1), personal discovery (E5), answer confidence and explainability (E10), plus the Phase 2 carry-over (E3, E4, E30, A5) |
| **Phase milestone** | **Sat 19 Dec:** all 32 NYPA requirements built except E2's Content Server connector (after award). Everything is on `dev`, tested end to end by four testers, and the RTM is re-scored. |
| **NYPA demo** | Mid-December, **planned Wed 16 Dec (date to be confirmed)**. Demo prep is in [PHASE3_NYPA_DEMO_PREP.md](PHASE3_NYPA_DEMO_PREP.md). |
| **Reviewer** | Johurul reviews Sandeep's PRs. Sandeep reviews Johurul's. |
| **Created** | 2026-12-01 |

**Source documents:** [EKP_IMPLEMENTATION_PLAN.md](../EKP_IMPLEMENTATION_PLAN.md) (workflow, RTM, database rules) · [KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md](../KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md) (E1 §4.1, E5 §4.2, E10 §4.3: FRs and acceptance) · [KMS_EKP_IMPLEMENTATION_SPECIFICATION.md](../KMS_EKP_IMPLEMENTATION_SPECIFICATION.md) · [Phase 2 overview](../phase2/PHASE2_OVERVIEW.md) · [E2E test plan workbook](../qa/EKP_E2E_Test_Plan_11_30_2026.xlsx)

---

## 1. Where we start

| | Count | Requirements |
|---|---|---|
| **Met and merged on `dev`** | **25 / 32** | E6–E9, E11–E29, E31, E32. From Phase 1 (A, B), Phase 2 E (all four milestones), C-M1–M3 and D-M1–M3. |
| **Phase 2 carry-over** | 3 + A5 | E3, E4 (C-M4, PR #44 open), E30 + A5 Power BI (D-M4, PR #45 open) |
| **Phase 3 (this plan)** | 3 | **E1, E5, E10** |
| **After award** | 1 (part) | E2: Content Server connector (`A-18`). SharePoint and ServiceNow are done. |

**Not in Phase 3:** Workstream G (RFP §6 security and architecture items S1, S3–S9, A2, A8). Decided 2026-12-01; planned later.

**If everything lands:** 31 / 32 met on 19 Dec, with only E2's Content Server part waiting for NYPA.

## 2. People

| Role | People | What they own |
|---|---|---|
| **Implementation** | **Johurul** | Phase 2 carry-over (finishes and merges #44 and #45) and **Workstream F1** (E10 explainability, E1 landing page and branding). Fixes bugs in A, D and E areas. |
| | **Sandeep** | **Workstream F2** (E5 personal discovery). Fixes bugs in B and C areas. |
| **End-to-end testing** | **Tanzeela, Azizur, Simran, Sandeep** | **Each tester runs every test**, in their own test org, so every cycle is also a full regression. See [PHASE3_TESTING.md](PHASE3_TESTING.md). |
| **NYPA demo prep** | **Tanzeela, Johurul** | Storyline, demo org and data, script, rehearsals, Q&A bank. Tanzeela leads the story; Johurul owns the build and environment. |

<!-- > **Load warning (Johurul):** two carry-over PRs, a workstream, demo prep, all of Sandeep's reviews and A/D/E bug fixes. The plan protects this by (1) closing the carry-over in the first three days, (2) treating E1.5 (department variants) as a stretch, and (3) letting demo prep use Tanzeela for everything that isn't environment or build work. If Johurul falls behind, E1.5 drops first, then the E1 widget list shrinks to search, recommendations and recent updates. -->

## 3. Workstreams

| Workstream | Owner | Requirements | Document | Branch |
|---|---|---|---|---|
| **Carry-over** C-M4 + D-M4 | Johurul | E3, E4, E30, A5 | [WS_C](../phase2/WS_C_TAXONOMY_SEMANTIC_LAYER.md), [WS_D](../phase2/WS_D_ANALYTICS_DASHBOARDS.md) | `feature/ekp-ws-c` (#44), `feature/ekp-ws-d` (#45) |
| **F1** Trust & landing | Johurul | **E10**, **E1** (+ A7 branding) | [WS_F1_EXPLAINABILITY_LANDING.md](WS_F1_EXPLAINABILITY_LANDING.md) | `feature/ekp-ws-f1` |
| **F2** Personal discovery | Sandeep | **E5** | [WS_F2_PERSONAL_DISCOVERY.md](WS_F2_PERSONAL_DISCOVERY.md) | `feature/ekp-ws-f2` |

E10 goes first in F1 because chat answers are the centre of the NYPA demo, and a visible confidence score with a "why this answer" panel is the strongest new thing to show.

## 4. Calendar

Every implementation milestone ends with a **merged PR into `dev`** and a short live demo on the `dev` build. Every test cycle ends with results in the tracker. **Dates don't move.** If a milestone is late, demo and test what's merged, and move the unfinished tasks into the next milestone.

| Date | Carry-over (Johurul) | WS-F1 (Johurul) | WS-F2 (Sandeep) | Testing (Tanzeela, Azizur, Simran, Sandeep) | Demo prep (Tanzeela, Johurul) |
|---|---|---|---|---|---|
| **Tue 1 Dec** | Start #45 | | Write F2 doc §4 (design) | **TC-1 starts:** full regression, 79 cases. Day-1 tests for E25/E26 started. | Kick-off |
| **Wed 2 Dec** | **CO-1: D-M4 #45 merged** | | **P3-1 schema PR merged** | TC-1 | |
| **Thu 3 Dec** | **CO-2: C-M4 #44 merged** | Start E10 | | TC-1 | |
| **Fri 4 Dec** | | | | **TC-1 results due** | **DP-1** demo brief |
| **Sat 5 Dec** | | | **F2-M1** saved searches + follow | **TC-2:** carry-over cases (E3, E4, E30, A5) + retests | |
| **Mon 7 Dec** | | | | **TC-2 results due** (+ F2-M1) | **DP-2** demo org and data ready |
| **Tue 8 Dec** | | **F1-M1** E10 confidence + explainability | | | |
| **Wed 9 Dec** | | | | **TC-3:** E10 + retests | **DP-3** script v1, first timed run |
| **Thu 10 Dec** | | | **F2-M2** watch notifications + topic hubs | **TC-3 results due** | |
| **Fri 11 Dec** | | | | **TC-4:** F2-M2 + retests | |
| **Sat 12 Dec** | | | | **TC-4 results due** | **DP-4** dress rehearsal + backup recordings |
| **Mon 14 Dec** | | **F1-M2** E1 landing page + branding | **F2-M3** personal homepage | **TC-5:** F1-M2, F2-M3 + demo-path run | |
| **Tue 15 Dec** | | | | **TC-5 results due (12:00)** | **DP-5** final rehearsal · **build freeze 12:00** |
| **Wed 16 Dec** | | | | | **NYPA demo (to be confirmed)** |
| **Thu 17 Dec** | **P3-INT** fix window, RTM re-score | ← | ← | **TC-6 starts:** final full regression, Phase 1–3 | **DP-6** debrief |
| **Sat 19 Dec** | **Phase 3 done** | ← | ← | **TC-6 results due, sign-off** | |

### 4.1 Build freeze for the demo

From **Tue 15 Dec 12:00 until the demo ends**, nothing merges into `dev` and the shared database isn't migrated. If the demo date moves, the freeze moves with it (24 hours before), and the milestone dates stay the same. Fixes found in rehearsal before the freeze go in through a normal PR.

### 4.2 Progress

| Milestone | Due | Owner | Status |
|---|---|---|---|
| CO-1 D-M4 (#45) | Wed 2 Dec | Johurul | Open |
| CO-2 C-M4 (#44) | Thu 3 Dec | Johurul | Open |
| P3-1 schema | Wed 2 Dec | Sandeep (review Johurul) | Not started |
| F2-M1 | Sat 5 Dec | Sandeep | Not started |
| F1-M1 | Tue 8 Dec | Johurul | Merged #48 (Wed 9 Dec) |
| F2-M2 | Thu 10 Dec | Sandeep | Not started |
| F1-M2 | Mon 14 Dec | Johurul | Merged #51 (Thu 17 Dec) |
| F2-M3 | Mon 14 Dec | Sandeep | Not started |
| P3-INT | Thu 17 – Sat 19 Dec | All | Not started |

## 5. Carry-over: C-M4 and D-M4 (Johurul)

Both PRs were opened on 28 Nov and are reviewed and finished by Johurul. The authors (Sandeep for #44, Simran for #45) answer questions about their code but aren't assigned work on them.

| Task | PR | Covers | Due | Done when |
|---|---|---|---|---|
| `CO-1` | #45 `feature/ekp-ws-d` | E30 search quality tab (CTR@k, reformulation, dwell, low-confidence share, feedback; gaps linked to queries), A5 reporting API + Power BI setup guide, analytics permissions | **Wed 2 Dec** | WS-D D-M4 acceptance; a Power BI Desktop connection loads daily metrics with the reporting key; 3–5 new test cases added to the workbook |
| `CO-2` | #44 `feature/ekp-ws-c` | E4 facets (F1-scoped counts, parent/child), E3.4 search weights in settings, term-set export (SKOS/CSV), C-11 evaluation report (nDCG@10) | **Thu 3 Dec** | WS-C C-M4 acceptance, including facet counts that differ for a member and a guest; E3 evaluation shows an improvement with the ontology; 3–5 new test cases added |

After both merge, the RTM marks E3, E4, E30 and A5 ✅, and testers pick them up in **TC-2**.

## 6. Branches and PRs

Same rules as Phase 2 ([PHASE2_OVERVIEW.md](../phase2/PHASE2_OVERVIEW.md) §3):

- **One branch per workstream for the phase**, cut from `dev` after CO-2 merges (Thu 3 Dec) for F1. F2 cuts now, then merges `dev` in after CO-1, CO-2 and P3-1.
- **Commit per change. One PR per milestone**, titled `WS-F2 M1: Saved searches and follow`. Open it **one working day before** the due date.
- **The PR must add its test cases** to the test plan workbook (see [PHASE3_TESTING.md](PHASE3_TESTING.md) §4). No test cases means the milestone isn't done.
- After a PR merges, merge `dev` back into the branch. Don't rebase a branch while its PR is open.

### 6.1 Schema: one Phase 3 migration up front (`P3-1`)

All Phase 3 models land in **one schema-only PR into `dev` by Wed 2 Dec** (Sandeep writes it, Johurul reviews). After it merges, `prisma migrate deploy` is run against the shared database and both branches merge `dev`.

| Model / field | For | Notes |
|---|---|---|
| `SavedSearch` (`orgId`, `userId`, `name`, `query`, `filters Json`, `notify`, `lastRunAt`, `lastSeenAt`) | F2 E5.4 | Unique (`userId`, `name`) |
| `Watch` (`orgId`, `userId`, `targetType` document \| topic \| term \| saved_search, `targetId`, `lastNotifiedAt`) | F2 E5.5 | Unique (`userId`, `targetType`, `targetId`); index (`targetType`, `targetId`) |
| `OrgMessage.confidenceScore Float?`, `OrgMessage.explanation Json?` | F1 E10.1–E10.2 | The existing `confidence` band stays, so old messages still show a band |

Landing page and branding config live in `OrgSetting` (F5) keys, so E1 needs no schema change except optionally a logo path, which also goes in `OrgSetting`.

Database rules from the plan §4.3 still apply: never `migrate reset`, never accept a reset prompt, never pass the live database as `--shadow-database-url`, unset any stray `DATABASE_URL`, and create migrations with `npm run ekp:migration:diff -- --name <name>`.

## 7. Shared files in Phase 3

| Shared file / area | Phase 3 change | Coordination |
|---|---|---|
| `prisma/schema.prisma` | `P3-1` only | One PR, Wed 2 Dec |
| `src/app/api/org/[orgId]/chat/route.js` | F1: numeric confidence, explanation, low-confidence next steps | F1 owns it in Phase 3. F2 doesn't change chat. |
| `src/lib/search/searchService.js` (F7) | Carry-over: facets and weights (#44). F2: saved-search re-run and new-match scan call it, without changing it. | Johurul owns F7 changes |
| Lifecycle, versions and supersede code paths (WS-B) | F2: emit a "document changed" event for watchers | Through one helper, `src/lib/watch/events.js`, called from those paths. Sandeep wrote much of WS-B. |
| `src/lib/notifications/` (F4) | F2: new types `watch.document_changed`, `watch.new_match`, `saved_search.new_results` | F2 adds types and preference labels |
| `src/components/layout/AppSidebar.jsx` | F1: Home (landing page). F2: My Home. | Agree the order in the F1/F2 doc review: Home, My Home, Knowledge Repository, … |
| Org Settings page | F1: **Landing page** and **Branding** tabs | F1 only |
| Repository page | Carry-over: facet panel (#44). F2: **Save search** and **Follow** buttons. | #44 merges first (Thu 3 Dec); F2 builds on it |
| `/org/[orgId]` route (org home) | F1: becomes the landing page instead of redirecting to the last department | F1 only. F2's personal home is a separate page, `/org/[orgId]/home`, shown on the landing page as a widget. |

## 8. Cross-workstream dependencies

| Needs | From | By | For |
|---|---|---|---|
| Facets and search weights (#44) | Carry-over | Thu 3 Dec | F2 saved searches store facet filters |
| `P3-1` schema | F2 (Sandeep) | Wed 2 Dec | F2 all milestones, F1-M1 |
| Answer feedback stored on `OrgMessage.feedback` | already exists | — | E10.4 and E30 (#45) |
| Personal home page and a small "My Home" summary component | F2-M3 | Mon 14 Dec | E1 landing page widget "My Home" (F1-M2). Until then the widget links to the page. |
| Recommendations (E6), trending topics, My Tasks counts | existing | — | E1 widgets and E5 personal home both reuse them, without copying |
| Demo org, data and personas | Demo prep DP-2 | Mon 7 Dec | Testers' demo-path run (TC-5) |

## 9. Rules for every Phase 3 feature

Same as the plan §4.4:
- RBAC on every API (`resolveOrgRole`, `canManageDepartment`; guests read-only).
- F1 document access for anything that lists or counts documents. This includes landing featured items, topic hubs, saved-search results, watch notifications and explanation panels. A notification must never reveal the title of a document the recipient can't open.
- `logAudit()` on every state change, including landing and branding config changes.
- Settings in F5 rather than constants (confidence bands, landing config, branding).
- Already-met requirements (E6–E9, E11–E29, E31, E32, and E3/E4/E30 once merged) must keep working. Testers' full regression cycles check this.

## 10. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Johurul overloaded (carry-over + F1 + demo + reviews) | F1-M2 late, E1 not in the demo | Carry-over done in week 1. E1.5 is a stretch. Tanzeela takes all demo content work. The E1 widget list can shrink. |
| #44/#45 need more work than expected | Carry-over spills into F1 time | Timebox: anything not done by Thu 3 Dec becomes a follow-up task in F1 week 2. Merge what passes acceptance. |
| E5 is the largest requirement (6 FRs) | F2-M3 late | Notifications are in-app first (email optional, E5.5 "should" for email). Topic hubs reuse the experts and topics pages. |
| Sandeep builds F2 and tests at the same time | F2 milestones or his test results late | Milestone work first on milestone days; one extra day for his TC-1 results (Sat 5 Dec). See [PHASE3_TESTING.md](PHASE3_TESTING.md) §1.1. |
| Testers find many regression bugs in TC-1 | Developers' milestone time eaten by fixes | Severity rules in [PHASE3_TESTING.md](PHASE3_TESTING.md) §5: only Critical and High interrupt milestone work. |
| Demo date moves | Freeze clashes with milestones | Freeze is always 24 h before the demo. Milestones don't move. |
| Shared dev database changes during the demo | Demo breaks | Build freeze (§4.1). Demo runs in its own org. Rehearsals on the frozen build. |
