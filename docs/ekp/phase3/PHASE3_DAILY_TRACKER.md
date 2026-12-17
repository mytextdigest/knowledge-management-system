# EKP Phase 3: Daily Tracker, 1–11 Dec 2026

Day-by-day tasks for everyone for the first 10 working days of Phase 3 (Sunday 6 Dec off), taken from [PHASE3_OVERVIEW.md](PHASE3_OVERVIEW.md), [PHASE3_TESTING.md](PHASE3_TESTING.md) and [PHASE3_NYPA_DEMO_PREP.md](PHASE3_NYPA_DEMO_PREP.md).

**How to update:** at the end of each day, tick `[x]` for finished tasks. If a task is blocked or moves to another day, leave it unticked and add a note after it, e.g. *(moved to Thu 3)* or *(blocked: waiting on #45)*.

## Milestones

| Due | Milestone | Owner | Done |
|---|---|---|---|
| Wed 2 Dec | **CO-1** D-M4 #45 merged (E30 search quality, A5 Power BI) | Johurul | [ ] |
| Wed 2 Dec | **P3-1** Phase 3 schema merged and deployed | Sandeep (review Johurul) | [ ] |
| Thu 3 Dec | **CO-2** C-M4 #44 merged (E3, E4 facets) | Johurul | [ ] |
| Fri 4 Dec | **TC-1** Test cycle 1: full regression, 79 cases (Sandeep's results due Sat 5 Dec) | Tanzeela, Azizur, Simran, Sandeep | [ ] |
| Fri 4 Dec | **DP-1** Demo brief agreed | Tanzeela, Johurul | [ ] |
| Sat 5 Dec | **F2-M1** Saved searches + follow (E5.4, E5.5) | Sandeep | [ ] |
| Mon 7 Dec | **TC-2** Test cycle 2: carry-over + F2-M1 | All testers | [ ] |
| Mon 7 Dec | **DP-2** NYPA Demo org and data ready | Johurul, Tanzeela | [ ] |
| Tue 8 Dec | **F1-M1** Confidence + explainability (E10) | Johurul | [x] *(merged Wed 9 Dec, #48)* |
| Wed 9 Dec | **DP-3** Demo script v1 + first timed run | Tanzeela, Johurul | [ ] |
| Thu 10 Dec | **F2-M2** Watch notifications + topic hubs (E5.3, E5.5, E5.6) | Sandeep | [ ] |
| Thu 10 Dec | **TC-3** Test cycle 3: E10 | All testers | [ ] |
| Sat 12 Dec | **TC-4** Test cycle 4: notifications + topic hubs (starts Fri 11, results due Sat 12) | All testers | [ ] |

## Tue 1 Dec

**Johurul**
- [ ] Phase 3 kick-off: share the plan, test plan workbook and test files with the team
- [ ] CO-1 · Review and finish D-M4 PR #45 (E30 search quality, A5 Power BI)
- [ ] Give Azizur access: test-site URL, accounts, test files
- [ ] F2-1 · Review Sandeep's F2 design (WS_F2 doc) and agree sidebar order

**Sandeep**
- [ ] F2-1 · Finish WS-F2 design (§3) and send for review
- [ ] P3-1 · Write the Phase 3 schema-only PR (SavedSearch, Watch, OrgMessage fields)
- [ ] TC-1 setup (S1–S7) in own test org; start E25-01 / E26-01 day 1

**Tanzeela**
- [ ] Demo prep kick-off with Johurul: segments, owners, timeline
- [ ] TC-1 setup (S1–S7); start E25-01 / E26-01 day 1; run E6–E11

**Azizur**
- [ ] TC-1 · Get test-site URL, accounts and test files from Johurul; TC-1 setup (S1–S7); start E25-01 / E26-01 day 1; run E6–E11

**Simran**
- [ ] TC-1 setup (S1–S7); start E25-01 / E26-01 day 1; run E6–E11
- [ ] CO-1 · Answer Johurul's questions on #45 (D-M4)

**End-of-day notes:**

## Wed 2 Dec

Due today: **CO-1, P3-1**

**Johurul**
- [ ] CO-1 · Merge D-M4 PR #45 into dev
- [ ] CO-1 · Add E30 and A5 test cases to the test workbook
- [ ] P3-1 · Review Sandeep's Phase 3 schema PR; run migrate deploy on the shared DB after merge
- [ ] Daily bug triage (15 min)

**Sandeep**
- [ ] P3-1 · Merge the schema PR; merge dev into feature/ekp-ws-f2
- [ ] CO-2 · Answer Johurul's questions on #44
- [ ] TC-1: E6–E11

**Tanzeela**
- [ ] TC-1: E13–E19; shared NGI org slot (E12, E16-04, E23-06, E32)
- [ ] DP-1 · Draft demo brief: audience, length, format, NYPA expectations

**Azizur**
- [ ] TC-1: E13–E19

**Simran**
- [ ] TC-1: E13–E19

**End-of-day notes:**

## Thu 3 Dec

Due today: **CO-2**

**Johurul**
- [ ] CO-2 · Finish and merge C-M4 PR #44 (E4 facets, E3 weights, term export)
- [ ] CO-2 · Add E3 and E4 test cases to the test workbook
- [x] F1-2 · Start E10: confidence score (0–100) and F5 setting *(done Wed 9 Dec)*
- [ ] Daily bug triage (15 min)

**Sandeep**
- [ ] F2-2/3 · Saved-search API + Save search button (with facets) + re-run from URL
- [ ] TC-1: E13–E19; E25-01 / E26-01 day 2

**Tanzeela**
- [ ] TC-1: E20–E24; E25-01 / E26-01 day 2
- [ ] DP-1 · Map demo segments to NYPA requirement numbers, with timings

**Azizur**
- [ ] TC-1: E20–E24; E25-01 / E26-01 day 2; shared NGI org slot (8 tests)

**Simran**
- [ ] TC-1: E20–E24; E25-01 / E26-01 day 2

**End-of-day notes:**

## Fri 4 Dec

Due today: **TC-1, DP-1**

**Johurul**
- [x] F1-2 · Store score + explanation on each answer; unit tests for each band *(done Wed 9 Dec)*
- [ ] DP-1 · Check the demo brief for technical feasibility with Tanzeela
- [ ] Review Sandeep's F2-M1 PR (saved searches + follow)
- [ ] Daily bug triage; fix Critical/High TC-1 bugs in A, D, E areas

**Sandeep**
- [ ] F2-4/5 · Watches API + Follow toggle; Following and Saved searches lists
- [ ] F2-6 · F2-M1 test cases in the workbook; open F2-M1 PR
- [ ] TC-1: E20–E24

**Tanzeela**
- [ ] TC-1: E27–E31; finish E25/E26; log all bugs. TC-1 results due.
- [ ] DP-1 · Finalise and agree the demo brief with Johurul

**Azizur**
- [ ] TC-1: E27–E31; finish E25/E26; log all bugs. TC-1 results due.

**Simran**
- [ ] TC-1: E27–E31; finish E25/E26; shared NGI org slot (8 tests); log all bugs. TC-1 results due.

**End-of-day notes:**

## Sat 5 Dec

Due today: **F2-M1**

**Johurul**
- [x] F1-3 · "Why this answer" panel: sources, match strength, stale/conflict flags *(done Wed 9 Dec)*
- [ ] Approve and merge F2-M1
- [ ] DP-2 · Create the NYPA Demo org, personas and connections (SharePoint, ServiceNow)

**Sandeep**
- [ ] Fix review comments; F2-M1 merged and demoed
- [ ] TC-1: E27–E31, finish E25/E26; shared NGI org slot (8 tests). TC-1 results due.

**Tanzeela**
- [ ] TC-2: E3, E4, E30, A5 cases
- [ ] DP-2 · Prepare NYPA-like demo content (decks, PDFs, procedures, taxonomy)

**Azizur**
- [ ] TC-2: E3, E4, E30, A5 cases (from #44, #45)

**Simran**
- [ ] TC-2: E3, E4, E30, A5 cases (from #44, #45)

**End-of-day notes:**

## Mon 7 Dec

Due today: **TC-2, DP-2**

**Johurul**
- [x] F1-4 · Low-confidence banner with next steps (rephrase, experts, report gap) *(done Wed 9 Dec)*
- [x] F1-5/6 · Feedback reasons; E10 test cases in the workbook; open F1-M1 PR *(done Wed 9 Dec, #48)*
- [ ] DP-2 · Load demo data: taxonomy, recordings, usage week, health examples
- [ ] Daily bug triage; fix TC-1/TC-2 bugs

**Sandeep**
- [ ] F2-7 · emitDocumentEvent hooks + watch.document_changed notifications
- [ ] Review Johurul's F1-M1 PR (E10)
- [ ] TC-2: E3, E4, E30, A5 cases + retests of fixed bugs

**Tanzeela**
- [ ] TC-2: F2-M1 saved search + follow cases; retests. TC-2 results due.
- [ ] DP-2 · Load content into the NYPA Demo org with Johurul; check each persona

**Azizur**
- [ ] TC-2: F2-M1 saved search + follow cases; retests. TC-2 results due.

**Simran**
- [ ] TC-2: F2-M1 saved search + follow cases; retests. TC-2 results due.

**End-of-day notes:**

## Tue 8 Dec

Due today: **F1-M1**

**Johurul**
- [x] Merge F1-M1 (E10) after review; demo on dev *(merged Wed 9 Dec, #48, EC2 worker updated; demo on dev not given yet)*
- [x] F1-7 · Start E1: landing page route and widgets *(done Tue 15 Dec; F1-M2 merged Thu 17 Dec, #51)*
- [ ] Daily bug triage

**Sandeep**
- [ ] F2-8/9 · watch.new_match on publish/tag; saved-search scan job
- [ ] Approve F1-M1
- [ ] TC-2 · Finish TC-2 (F2-M1 cases are self-check)

**Tanzeela**
- [ ] DP-3 · Write demo script v1: clicks, questions, talking lines per segment
- [ ] Re-test bugs marked Fixed; read the E10 test cases

**Azizur**
- [ ] Re-test bugs marked Fixed; finish any multi-day tests; read the E10 test cases

**Simran**
- [ ] Re-test bugs marked Fixed; finish any multi-day tests; read the E10 test cases

**End-of-day notes:**

## Wed 9 Dec

Due today: **DP-3**

**Johurul**
- [ ] DP-3 · First timed run of the demo script with Tanzeela; log fixes
- [x] F1-8 · Landing page editor in Org Settings + preview as member *(done Tue 15 Dec)*
- [ ] Review Sandeep's F2-M2 PR (notifications + topic hubs)

**Sandeep**
- [ ] F2-10/11 · Notification preferences; term and topic hubs with Follow
- [ ] F2-12 · F2-M2 test cases; open F2-M2 PR
- [ ] TC-3: E10 cases + chat re-run

**Tanzeela**
- [ ] DP-3 · First timed run of the script with Johurul
- [ ] TC-3: E10 cases + chat re-run

**Azizur**
- [ ] TC-3: E10 cases (confidence, Why this answer, low-confidence, feedback)

**Simran**
- [ ] TC-3: E10 cases (confidence, Why this answer, low-confidence, feedback)

**End-of-day notes:**

## Thu 10 Dec

Due today: **F2-M2, TC-3**

**Johurul**
- [ ] Approve and merge F2-M2
- [x] F1-9 · Branding: logo upload, colours, contrast check *(done Tue 15 Dec)*
- [ ] Daily bug triage; fix TC-3 (E10) bugs

**Sandeep**
- [ ] Fix review comments; F2-M2 merged and demoed
- [ ] TC-3 · Finish TC-3

**Tanzeela**
- [ ] TC-3 · Finish TC-3; log bugs
- [ ] DP-4 · Update the script from the first run; start the Q&A bank

**Azizur**
- [ ] TC-3: chat re-run (E7–E9, E11 citations); log bugs. TC-3 results due.

**Simran**
- [ ] TC-3: chat re-run (E7–E9, E11 citations); log bugs. TC-3 results due.

**End-of-day notes:**

## Fri 11 Dec

**Johurul**
- [x] F1-10 · Permission filtering of featured items; E1 test cases *(done Tue 15 Dec; E1-01 to E1-13 in the workbook)*
- [ ] DP-4 · Prepare dress rehearsal (Sat 12): build, accounts, recording setup
- [ ] Daily bug triage

**Sandeep**
- [ ] F2-13 · Start My Home page (E5.2)
- [ ] TC-4: notifications and topic hubs (self-check) + retests

**Tanzeela**
- [ ] TC-4: notifications and topic hubs (Member + Guest)
- [ ] DP-4 · Plan the dress rehearsal (Sat 12): panel, roles, recording list

**Azizur**
- [ ] TC-4: notifications, preferences, term and topic hubs (Member + Guest)

**Simran**
- [ ] TC-4: notifications, preferences, term and topic hubs (Member + Guest)

**End-of-day notes:**
