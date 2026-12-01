# EKP Phase 3: NYPA Demo Preparation

| | |
|---|---|
| **Team** | Tanzeela (lead: storyline, content, script, Q&A) · Johurul (build, environment, demo data, technical answers) |
| **Demo date** | Mid-December, **planned Wed 16 Dec (date to be confirmed with NYPA)** |
| **Build freeze** | 24 hours before the demo: Tue 15 Dec 12:00 if the demo is Wed 16 Dec (see [PHASE3_OVERVIEW.md](PHASE3_OVERVIEW.md) §4.1) |
| **Source** | NYPA RFP Q26-7821RJM; NYPA Q&A on the demo (#84, #173: demo within 2 weeks of shortlisting); vendor Q&A facts (volumes, Semaphore, VTT/MP4/PPT, Copilot via MCP) |

## 1. What the demo must prove

The demo is scored against the RFP's requirements, so every segment maps to requirement numbers. The order follows NYPA's priorities in the Q&A: SharePoint first (the only mandatory item), then their real content (PowerPoint, PDF, MP4 with VTT), then governance and taxonomy.

| # | Segment | Shows | Requirements | Built in |
|---|---|---|---|---|
| 1 | **Sign in and front door** | Microsoft sign-in, the NYPA-branded landing page, My Home | S2, E1, A7, E5.2 | A, F1-M2, F2-M3 |
| 2 | **SharePoint, permission-aware** | Two users, same question, different answers; *Open in SharePoint*; no-copy mode | E2, E32, E8 | A |
| 3 | **NYPA's content** | A deck cited at "slide 7"; a Teams recording cited at 12:34 with chapters; a scanned nameplate found by its serial number | E11, E13 | E |
| 4 | **Answers you can trust** | Confidence score, *Why this answer*, a stale source flagged, a low-confidence answer with experts | E7, E9, E10 | F1-M1 |
| 5 | **Taxonomy (Semaphore)** | SKOS import of NYPA-style terms, re-import diff, auto-tagging with review, synonym search, facets | E15, E16, E3, E4 | C |
| 6 | **Governance** | Summary review, publishing workflow with two stages, review policy task, *May be outdated*, decommission with audit trail | E19–E26 | B |
| 7 | **Personal discovery** | Save a search, follow a term, publish a new document → notification and My Home update; topic hub | E5 | F2 |
| 8 | **Insight** | Content health, usage and adoption, search quality, governance metrics; Power BI connection | E28–E31, A5 | D, carry-over |
| 9 | **Close** | Recap mapped to the 32 requirements; what comes after award (Content Server, Semaphore API, Azure OpenAI US region) | E2, S9 | — |

**Segments 1, 4 and 7 depend on Phase 3 milestones** (F1-M1 Tue 8 Dec, F2-M2 Thu 10 Dec, F1-M2 and F2-M3 Mon 14 Dec). If any of these isn't merged by the freeze, that segment uses its fallback (§5), and the script keeps its place so the story still flows.

## 2. Milestones

| ID | Due | Owner | Deliverable | Done when |
|---|---|---|---|---|
| `DP-1` Demo brief | **Wed 2 Dec** | Tanzeela (Johurul checks feasibility) | One page: audience, length, format (live or remote), NYPA's stated demo expectations, the segment list (§1) with timing, what we won't show | Agreed by Tanzeela and Johurul; open questions sent to the NYPA contact |
| `DP-2` Demo org and data | **Sat 5 Dec** | Johurul (environment), Tanzeela (content) | A dedicated **NYPA Demo** org on `dev` (§3) with personas, content, taxonomy, a SharePoint connection and a ServiceNow connection | Every demo step from Phase 1 and 2 can be clicked through on it |
| `DP-3` Script v1 + first run | **Wed 9 Dec** | Tanzeela | Click-by-click script per segment, with the exact question to type, who's signed in, and the line to say; timed first run | Run finished within the agreed length; a list of fixes and gaps |
| `DP-4` Dress rehearsal | **Sat 12 Dec** | Tanzeela + Johurul, whole team as the NYPA panel | Full run with interruptions and questions; **backup screen recordings** of every segment; Q&A bank v1 | Every segment has a recording; the panel's questions are in the Q&A bank with answers |
| `DP-5` Final rehearsal | **Tue 15 Dec** (before the freeze) | Tanzeela + Johurul | Run on the frozen build with Phase 3 segments in or switched to their fallbacks; final checklist (§4) | Clean run on time; checklist ticked |
| **Demo** | **Wed 16 Dec (to be confirmed)** | Tanzeela presents, Johurul drives and answers technical questions | | |
| `DP-6` Debrief | **Thu 17 Dec** | Tanzeela | NYPA's questions, objections and requests, turned into backlog items and RTM notes | Shared with the team in `P3-INT` |

## 3. Demo org and data (DP-2)

**Org:** a new org named **NYPA Demo** on `dev`, used only for the demo and rehearsals. Testers don't use it except in TC-5.

**Personas** (separate browser profiles, named on screen):

| Persona | Role | Used for |
|---|---|---|
| KM Admin | Super admin | Settings, taxonomy, workflows, dashboards |
| Engineer (Generation) | Employee, Engineering | Questions, saved searches, follow, My Home |
| Engineer (Microsoft test user) | Employee via Microsoft sign-in | SharePoint permission segment |
| Reviewer | Department admin | Approvals, summary review |
| Guest | Guest | Read-only and permission contrast |

**Content (NYPA-like, no real NYPA data):**
- Decks, PDFs and procedures on hydro, transmission and safety.
- A Teams-style recording with a VTT transcript, plus one recording without a transcript.
- A scanned nameplate image.
- A SKOS taxonomy of about 200 terms in 4+ levels, with synonyms (shaped like Semaphore's), and a changed copy for the re-import diff.
- Two duplicates, one stale document and one broken link, so the health dashboard has something to show.
- A week of usage activity (`d7-seed-usage-week.mjs`).
- Start from `docs/ekp/qa/test-data/` and the M3 fixture corpus.

**Connections:** SharePoint (NGI test tenant, Engineering site) and ServiceNow (dev instance; wake it from developer.servicenow.com before every rehearsal and the demo).

## 4. Demo-day checklist (DP-5)

- [ ] Build freeze in place; `dev` deployed and the worker healthy (no stuck jobs).
- [ ] ServiceNow instance awake; SharePoint sync run in the last hour; Microsoft test users can sign in.
- [ ] Browser profiles signed in for each persona; zoom at 110–125% for screen sharing; notifications from other apps off.
- [ ] Every demo question asked once that morning (warms caches, confirms answers).
- [ ] Backup recordings open in a player, one per segment.
- [ ] Q&A bank printed or open on a second screen.
- [ ] Timer and segment owner for each part agreed.
- [ ] No pricing on any screen or slide.

## 5. Fallbacks

| If | Then |
|---|---|
| A Phase 3 milestone isn't merged by the freeze | Show the backup recording made from the branch build, say it's in final testing, and move on |
| Live sign-in or SharePoint fails | Switch to the pre-signed-in profile, or the segment recording |
| An AI answer comes out different or weak | Use the low-confidence moment to show E10 (banner, experts), then the recorded answer |
| The ServiceNow instance is asleep | Skip to the recording; mention that it syncs on a schedule |

## 6. Q&A bank (start list)

Tanzeela owns this list; Johurul writes the technical answers by DP-4.

- How does KMS keep SharePoint permissions in sync, and how fast? (Q&A #99: under 5 minutes)
- Can it work with our Semaphore model and term store rather than replace it? (Q&A #16, #177)
- Where does AI processing run, and is our data used for training? (S9, Q&A #32, #180, #192)
- How do 300 hours of recordings get processed, and at what cost? (Q&A #62, #230)
- Classification throughput: 500 documents in 30 minutes? (NFR-5, Q&A #65)
- Copilot / MCP integration? (vendor Q&A facts)
- Content Server: when, and how? (E2, after award)
- How do KM admins avoid becoming a bottleneck for human review? (Q&A #195)
- Data export and portability? (Q&A #155, S1)
- Security architecture: SSO/SAML, encryption, single tenant, pen test (RFP §6, Workstream G, after Phase 3)
