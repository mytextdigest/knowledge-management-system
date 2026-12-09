# EKP Phase 3: End-to-End Testing Plan

| | |
|---|---|
| **Testers** | Tanzeela, Azizur, Simran, Sandeep (alongside his WS-F2 work) |
| **Window** | Tue 1 Dec – Sat 19 Dec 2026 |
| **Tracker** | [EKP_E2E_Test_Plan_11_30_2026.xlsx](../qa/EKP_E2E_Test_Plan_11_30_2026.xlsx) (upload to the team drive as a shared sheet; one copy for everyone) |
| **Test files** | [docs/ekp/qa/test-data/](../qa/test-data/) |
| **Triage owner** | Johurul (bugs in A, C-M4, D, E, F1 areas → Johurul; B, C, F2 areas → Sandeep) |

## 1. How testing works this phase

- **Nobody splits the tests. Each tester runs every test**, in their own test org (setup S1–S7 on the workbook's Read Me tab). Four independent runs of everything give us a full regression each cycle and catch bugs that only show up for one person's data or browser.
- **No role split.** Each tester creates their own Admin and Member accounts (and a Guest if a test needs one), so no tester waits for another.
- **Short, frequent cycles.** Six test cycles of 2–4 days, each tied to what merged just before it. Every cycle also re-tests the bugs fixed since the last one.
- **Developers write the test cases for what they build.** A milestone PR isn't done until its test cases are in the workbook (§4).

### 1.1 Sandeep as a tester

Sandeep runs every test in every cycle, at the same time as building WS-F2. To keep both on track:
- **Testing comes after milestone work on milestone days.** On a day an F2 milestone is due (Wed 2, Sat 5, Thu 10, Mon 14 Dec), Sandeep finishes the milestone first and tests afterwards.
- **TC-1 gets one extra day for Sandeep** (results due Sat 5 Dec instead of Fri 4), because his week 1 also has the P3-1 schema PR and F2-M1. His shared NGI org slot is Sat 5 Dec.
- **Testing his own features is a self-check.** Sandeep's results on F2 tests (E5) count in the tracker like everyone else's, but the other three testers' results on E5 are what show the feature works for someone who didn't build it.
- **Bugs he finds in his own areas (B, C, F2)** he logs like everyone else, then fixes them under the normal severity rules.

## 2. Test cycles

| Cycle | Dates | What's tested | Cases (approx.) | Results due |
|---|---|---|---|---|
| **TC-1** Full regression, Phase 1 + 2 | **Tue 1 – Fri 4 Dec** | All 79 existing cases (25 requirements). Start the multi-day tests (E25-01, E25-02, E25-03, E26-01) on day 1. Shared NGI org tests in your booked slot (§3). | 79 | **Fri 4 Dec, end of day** (Sandeep: Sat 5 Dec) |
| **TC-2** Carry-over + save and follow | **Sat 5 – Mon 7 Dec** | New cases for #45 (E30 search quality, A5 Power BI) and #44 (E4 facets, E3 ontology search, term export). F2-M1 saved searches and follow. Re-test TC-1 bugs marked Fixed. Finish the multi-day tests. | ~15 + retests | **Mon 7 Dec** |
| **TC-3** Answer trust | **Wed 9 – Thu 10 Dec** | F1-M1: confidence score, *Why this answer*, low-confidence banner, feedback (E10). Re-test fixes. Quick check of the chat tests from TC-1 (E7–E9, E11 citations), because F1-M1 changes chat. | ~8 + chat re-run + retests | **Thu 10 Dec** |
| **TC-4** Stay informed + topic hubs | **Fri 11 – Sat 12 Dec** | F2-M2: notifications for followed documents, topics and saved searches; preferences; term and topic hubs (incl. permissions with Member and Guest). Re-test fixes. | ~10 + retests | **Sat 12 Dec** |
| **TC-5** Front door + demo path | **Mon 14 – Tue 15 Dec (12:00)** | F1-M2 landing page and branding (E1); F2-M3 My Home (E5.2). Run the NYPA demo script once on the demo org as a member of the audience would see it (Azizur, Simran and Sandeep; Tanzeela is rehearsing). Re-test fixes. | ~10 + demo script | **Tue 15 Dec, 12:00** (before the build freeze) |
| *Demo day* | *Wed 16 Dec* | *No testing on the demo org. Don't change the demo org's data.* | | |
| **TC-6** Final regression, Phase 1–3 | **Thu 17 – Sat 19 Dec** | Every case in the workbook (about 120), all four testers. This is the sign-off run. | ~120 | **Sat 19 Dec** |

**If a milestone merges late,** its cases move into the next cycle and the cycle dates stay the same.

## 3. Day-by-day for week 1 (TC-1)

| Day | All testers | Shared NGI org slot (one tester at a time) |
|---|---|---|
| **Tue 1 Dec** | Setup S1–S7. Azizur: get the test site URL and test files from Johurul first. Start E25-01 day 1 and E26-01 day 1. Run E6–E11. | — |
| **Wed 2 Dec** | E13–E19 | **Tanzeela**: E12-01, E12-02, E16-04, E23-06, E32-01 to E32-04 |
| **Thu 3 Dec** | E20–E24. E25-01 / E26-01 day 2. | **Azizur**: same 8 tests |
| **Fri 4 Dec** | E27–E31, finish E25, E26. Log all bugs. | **Simran**: same 8 tests |
| **Sat 5 Dec** | Sandeep finishes any TC-1 tests left over (see §1.1) | **Sandeep**: same 8 tests |

The shared NGI tests change sharing settings in the Microsoft test tenant. Put the baseline back after your slot (WS-A test manual §3.3) so the next tester starts clean.

## 4. Test cases for new work

| Milestone | Who writes the cases | Into the workbook by | Expected cases |
|---|---|---|---|
| CO-1 D-M4 (#45) | Johurul | Wed 2 Dec | E30-01 … (no-results list, CTR@k, reformulation, dwell, low-confidence share, feedback, gaps linked to queries), A5-01 (Power BI connection with the setup guide) |
| CO-2 C-M4 (#44) | Johurul | Thu 3 Dec | E4-01 … (parent then child facet, counts differ for member and guest, combine with filters), E3-01 (synonym search finds a document), term set export |
| F2-M1 | Sandeep | Sat 5 Dec | E5-01 … save, re-run, rename, delete a search; follow and unfollow |
| F1-M1 | Johurul | Tue 8 Dec | E10-01 … score and band, panel content, stale/conflict flags, low-confidence next steps, feedback reasons, no inaccessible source in the panel |
| F2-M2 | Sandeep | Thu 10 Dec | E5-xx notifications (each event type), preferences, term hub, topic hub, guest view |
| F1-M2 | Johurul | Mon 14 Dec | E1-01 … edit each landing block, widgets on/off, preview as member, logo and colours, featured item hidden from a member, contrast warning |
| F2-M3 | Sandeep | Mon 14 Dec | E5-xx My Home cards; the PRS E5 acceptance scenario end to end |

Rules for writing cases (same as the existing 79): plain click paths using the exact labels on screen; one expected result a non-developer can judge; name any test file; mark tests that need the shared NGI org or more than one day. Add any new test files to `docs/ekp/qa/test-data/`.

## 5. Bugs

**Logging:** every Fail gets a row on the Bugs tab (BUG-001 …) with steps, expected, actual and a screenshot link, and the Bug ID goes in the test row. If two testers hit the same bug, the second one adds their name and test ID to the existing bug instead of a new row.

**Daily triage (15 minutes, after the daily update):** Johurul sets the severity, assigns the bug to Johurul or Sandeep by area, and marks duplicates.

| Severity | Meaning | Fix by |
|---|---|---|
| **Critical** | Someone sees a document they shouldn't; data loss; a whole feature unusable; the demo path broken | Same day. Interrupts milestone work. |
| **High** | A requirement's "Done when" isn't met; no workaround | Next working day. Interrupts milestone work. |
| **Medium** | Works partly or confusingly; workaround exists | Within the current or next cycle. Doesn't interrupt milestones. |
| **Low** | Cosmetic, wording, layout | Backlog; fixed when touching that area. |

**Re-testing:** a developer sets *Fixed* and the PR number. Every tester who failed that test re-tests it in the next cycle and sets *Re-tested OK* or re-opens it.

## 6. Sign-off (Sat 19 Dec)

Phase 3 testing is signed off when:
1. Every test in the workbook has been run by all four testers in TC-6.
2. There are no open Critical or High bugs.
3. Every Medium bug is fixed or has an agreed decision (Won't fix, or moved to the next phase) noted on the Bugs tab.
4. The Requirements tab shows each requirement as verified, except E2's Content Server part.

The RTM in [EKP_IMPLEMENTATION_PLAN.md](../EKP_IMPLEMENTATION_PLAN.md) §5 is re-scored from this result in `P3-INT`.

## 7. Tracker changes for four testers

Because everyone runs every test, the Test Cases tab has a **set of result columns per tester** (Status, Date tested, Notes, Bug ID for Tanzeela, Azizur, Simran and Sandeep), and an **Overall** column:
- Pass only when all four pass.
- Fail if anyone fails.
- Blocked if anyone is blocked and nobody failed.
- In progress while some testers have passed it and others haven't run it yet.
- Not run if nobody has run it.

The Requirements tab counts the Overall column.
