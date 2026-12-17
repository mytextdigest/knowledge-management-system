# Workstream F2: Personal Discovery (Phase 3)

| | |
|---|---|
| **Owner** | Sandeep |
| **Reviewer** | Johurul |
| **Requirements** | **E5** role-based discovery, personalized homepages, topic hubs, saved searches and watchlists |
| **Foundations used** | F1 document access, F2 audit, F3 scheduled jobs, F4 notifications, F7 search service, WS-C taxonomy (terms, `ancestorIds`, relations), WS-C facets (#44) |
| **Window** | Tue 1 Dec – Mon 14 Dec 2026, integration to Sat 19 Dec |
| **Branch** | `feature/ekp-ws-f2`, one PR per milestone (see [PHASE3_OVERVIEW.md](PHASE3_OVERVIEW.md) §6) |
| **Status** | Planned 2026-12-01 |

**Source documents:** [KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md](../KMS_EKP_PRODUCT_REQUIREMENTS_SPECIFICATION.md) (§4.2 E5) · [EKP_IMPLEMENTATION_PLAN.md](../EKP_IMPLEMENTATION_PLAN.md) (Workstream F) · [WS_C_TAXONOMY_SEMANTIC_LAYER.md](../phase2/WS_C_TAXONOMY_SEMANTIC_LAYER.md) (terms and facets you built)

## 1. Scope

| Milestone | Covers | Due | Demo |
|---|---|---|---|
| **P3-1** Schema | `SavedSearch`, `Watch`, F1's `OrgMessage` fields | **Wed 2 Dec** | Schema-only PR merged and deployed to the shared database |
| **F2-M1** Save and follow | E5.4, E5.5 (follow part), E5.1 check | **Sat 5 Dec** | Save a repository search with facets and re-run it in one click. Follow a document, a topic and a saved search; see them listed under *Following*. |
| **F2-M2** Stay informed + topic hubs | E5.5 (notify part), E5.6, E5.3 | **Thu 10 Dec** | A new document matching a followed topic is published; the follower gets a notification and an email (if on). A topic hub shows top documents, recent changes, related topics, experts, decisions and lessons. |
| **F2-M3** My Home | E5.2 | **Mon 14 Dec** | A user's home shows their watchlist updates, saved searches with new-result counts, recommendations, recently viewed and their tasks. |

**PRS acceptance (all of E5):** a user saves a search and follows a topic. When a new document matching both is published, it appears on their homepage and they get a notification. A topic hub shows only content the viewer may access.

**Out of scope:** daily or weekly email digests (immediate notifications only; a digest is a later enhancement, as in F4). Following people. Sharing saved searches with others.

## 2. Today

| Area | What exists |
|---|---|
| E5.1 role/department-scoped discovery | Met: F1 access predicate everywhere, department pages, recommendations scoped by department |
| Topics | Org topics (`Topic`, `TopicDocument`, `TopicExpertise`), Topic Evolution page, experts by topic |
| Taxonomy | Term sets, terms with `ancestorIds`, `TermRelation`, `DocumentTerm` (WS-C) |
| Facets | C-M4 (#44): facet panel on search and repository, F1-scoped counts. Merges Thu 3 Dec. |
| Starred documents | `starred` on documents (personal favourites) |
| Notifications | F4: `notify()`, bell, notifications page, preferences per type |
| Recently viewed | `DocumentInteraction` (`type: view`) |
| Tasks | My Tasks (workflow approvals and periodic reviews) |
| Decisions, lessons | Decisions page, `Lesson` model |

## 3. Design

### 3.1 Data (`P3-1`, Wed 2 Dec)

```prisma
model SavedSearch {
  id         String    @id @default(cuid())
  orgId      String
  userId     String
  name       String
  query      String    @default("")
  filters    Json      // department, type, lifecycle, date, facets { fieldId: [termId] }
  notify     Boolean   @default(true)
  lastRunAt  DateTime? @map("last_run_at")   // last scan for new results
  lastSeenAt DateTime? @map("last_seen_at")  // user last opened it (for "N new")
  createdAt  DateTime  @default(now()) @map("created_at")
  @@unique([userId, name])
  @@index([orgId, notify])
}

model Watch {
  id             String    @id @default(cuid())
  orgId          String
  userId         String
  targetType     String    // "document" | "topic" | "term" | "saved_search"
  targetId       String
  lastNotifiedAt DateTime? @map("last_notified_at")
  createdAt      DateTime  @default(now()) @map("created_at")
  @@unique([userId, targetType, targetId])
  @@index([targetType, targetId])
}
```

Plus F1's `OrgMessage.confidenceScore Float?` and `OrgMessage.explanation Json?` in the same migration. Johurul reviews; merge order is P3-1 first, then both branches merge `dev`.

### 3.2 Saved searches (E5.4)

- A **Save search** button on the repository search (query + all filters, including facets from #44). Name it; on by default: *Notify me about new results*.
- `/api/org/[orgId]/saved-searches` (list, create, rename, delete, toggle notify). Owner only. Guests can save searches but get no email.
- **Re-run in one click:** opening a saved search loads the repository with the query and filters in the URL. It always runs through F7 with the current user's permissions, so it never shows what they can't open today.
- A **Saved searches** list on My Home (F2-M3) and in a small menu next to the search box.

### 3.3 Follow (E5.5)

- A **Follow / Following** toggle on: the document page, the topic hub, a taxonomy term (on its hub), and a saved search.
- `/api/org/[orgId]/watches` (list, follow, unfollow). Following needs read access to the target. If access is lost later, the watch stays but produces nothing.
- A **Following** list on My Home with unfollow.

### 3.4 Notifications (E5.5, E5.6)

| Event | Who is notified | Trigger | Type |
|---|---|---|---|
| A followed document changes: new version, published, superseded (with a link to the replacement), archived or retired | Its followers | `src/lib/watch/events.js` `emitDocumentEvent(doc, kind)`, called from the lifecycle, versions, supersede and SharePoint-sync code paths | `watch.document_changed` |
| A new document is published that's tagged with a followed term (or its narrower terms) or belongs to a followed topic | Followers of that term or topic | On publish, and when a tag is accepted or a topic assignment is made | `watch.new_match` |
| New results for a saved search with notify on | Its owner | F3 job `watch.saved-search-scan` (hourly, starts on): re-runs each search through F7 for documents published since `lastRunAt` | `saved_search.new_results` |

- **Every notification is checked with F1 for its recipient** before it's sent. A follower who can't open the new document gets nothing (never a title).
- **No floods:** at most one notification per watch per hour. Several new matches are grouped ("3 new documents match *Transformer Maintenance*").
- The actor doesn't get notified about their own change.
- **Preferences (E5.6):** the three new types appear on the existing notification preferences page (in-app and email each on/off). Email defaults to off for `watch.new_match` and `saved_search.new_results`, and on for `watch.document_changed`.

### 3.5 Topic hubs (E5.3)

One page layout for both kinds of topic:
- **Taxonomy term hub:** `/org/[orgId]/terms/[termId]`
- **Auto-discovered topic hub:** `/org/[orgId]/topics/[topicId]`

| Section | Source |
|---|---|
| Header: name, synonyms, breadcrumb (broader terms), Follow button, document count | Term / Topic |
| Top documents | F7 search filtered by the term and its descendants (`ancestor_ids @> ARRAY[termId]`), ranked by relevance and views |
| Recent changes | Documents in the hub published or updated in the last 30 days |
| Related topics | Broader, narrower and related terms (`TermRelation`); for topics, nearby topics |
| Experts | `TopicExpertise` (existing experts logic) |
| Related decisions and lessons | Decisions and lessons linked to the hub's documents |

- All lists and counts go through F1. The count is of documents the viewer can open.
- Entry points: term chips on document pages and facet labels link to the term hub; topic names on Experts and Topic Evolution link to the topic hub.

### 3.6 My Home (E5.2)

`/org/[orgId]/home`, with **My Home** in the sidebar under Home. Cards:
1. **Updates from what you follow:** recent `watch.*` notifications, grouped.
2. **Saved searches:** each with "N new" since `lastSeenAt` and one-click run.
3. **Recommended for you:** E6 recommendations (existing API).
4. **Recently viewed:** last 10 from `DocumentInteraction`.
5. **My tasks:** approvals and reviews (existing task counts and list).
6. **Following:** documents, topics, terms and saved searches, with unfollow.

Export a compact `MyHomeSummary` component for F1's landing-page widget (F1-M2 uses it; until then the widget links to the page).

## 4. Milestones

### P3-1 Schema (due Wed 2 Dec)
- Schema-only PR with §3.1 models and F1's fields. Migration generated with `npm run ekp:migration:diff -- --name ekp_p3_schema`. After merge, Johurul runs `prisma migrate deploy` on the shared database and confirms there's no drift.

### F2-M1 Save and follow (due Sat 5 Dec)
- **Build:** `F2-2` saved-search API and Save search button (with #44 facet filters). `F2-3` re-run from URL. `F2-4` watches API and Follow toggle on the document page and saved searches. `F2-5` *Following* and *Saved searches* lists (temporary page until My Home). `F2-6` test cases.
- **Edge cases:** saving with the same name (ask to replace); a saved search whose facet term was merged or deprecated (follow `mergedIntoId`, drop deprecated with a note); following a document you then lose access to; a guest.
- **Demo:** filter the repository by *Asset Type → Transformer* and the query "maintenance", save it, clear the filters, re-run it in one click. Follow a document and the saved search.

### F2-M2 Stay informed + topic hubs (due Thu 10 Dec)
- **Build:** `F2-7` `emitDocumentEvent` hooks + `watch.document_changed`. `F2-8` `watch.new_match` on publish and tag acceptance. `F2-9` `watch.saved-search-scan` job. `F2-10` preferences for the new types. `F2-11` term and topic hubs with Follow. `F2-12` test cases.
- **Edge cases:** a document published into a department the follower can't see (no notification); a burst of 50 publishes (grouped, at most one per hour per watch); a superseded followed document (the notification links to the replacement); the scan job running twice (idempotent through `lastRunAt`).
- **Demo:** Member follows the term *Lockout Tagout* and a saved search. Admin publishes a new LOTO procedure. Member gets a bell notification (and email if on). Open the term hub: top documents, recent changes, related terms, experts. As a guest, restricted documents don't appear and the count is lower.

### F2-M3 My Home (due Mon 14 Dec)
- **Build:** `F2-13` My Home page and sidebar entry. `F2-14` `MyHomeSummary` for the landing widget. `F2-15` test cases. `F2-16` E5 end-to-end acceptance test (save + follow → publish → home + notification).
- **Demo:** the PRS acceptance scenario end to end on the demo org.
- **Acceptance (PRS E5):** as in §1, plus a topic hub shows only content the viewer may access, verified with a member and a guest.

## 5. Open questions

| # | Question | Who | Default until decided |
|---|---|---|---|
| F2Q-1 | Is My Home the default landing for users, or is the org landing page (E1)? | Johurul + Sandeep | Org landing page (E1.1 says one org-level entry point); My Home is one click away and a widget on it |
| F2Q-2 | Should following a term include its narrower terms? | Sandeep | Yes, by default |
| F2Q-3 | Email for new matches: on or off by default? | Team | Off (avoid noise in the demo org) |

## 6. Task tracker

| Task ID | Milestone · Title | Status | Depends on | PR | Started | Completed |
|---|---|---|---|---|---|---|
| `F2-1` | Review this document (Johurul); agree sidebar order with F1 | `TODO` | — | | | |
| `P3-1` | Schema-only PR: `SavedSearch`, `Watch`, `OrgMessage` fields; deploy to shared DB | `DONE` | `F2-1` | #46 | | 2026-12-07 |
| `F2-2` | M1 · Saved-search API + Save search button (with facets) | `DONE` | `P3-1`, `CO-2` | #47 | | 2026-12-09 |
| `F2-3` | M1 · Re-run a saved search from the URL | `DONE` | `F2-2` | #47 | | 2026-12-09 |
| `F2-4` | M1 · Watches API + Follow on document and saved search | `DONE` | `P3-1` | #47 | | 2026-12-09 |
| `F2-5` | M1 · Following and Saved searches lists | `DONE` | `F2-2`, `F2-4` | #47 | | 2026-12-09 |
| `F2-6` | M1 · Test cases added to the workbook | `DONE` | `F2-5` | #47 | | 2026-12-09 |
| `F2-M1` | **Milestone PR + demo: Save and follow** (Sat 5 Dec) | `DONE` | `F2-2`–`F2-6` | #47 | | 2026-12-12 |
| `F2-7` | M2 · `emitDocumentEvent` hooks + `watch.document_changed` | `IN REVIEW` | `F2-M1` | #49 | 2026-12-17 | |
| `F2-8` | M2 · `watch.new_match` on publish and tag acceptance | `IN REVIEW` | `F2-7` | #49 | 2026-12-17 | |
| `F2-9` | M2 · `watch.saved-search-scan` job | `IN REVIEW` | `F2-M1` | #49 | 2026-12-17 | |
| `F2-10` | M2 · Notification preferences for the new types | `IN REVIEW` | `F2-7` | #49 | 2026-12-17 | |
| `F2-11` | M2 · Term and topic hubs with Follow | `IN REVIEW` | `F2-4` | #49 | 2026-12-17 | |
| `F2-12` | M2 · Test cases added to the workbook | `IN REVIEW` | `F2-11` | #49 | 2026-12-17 | |
| `F2-M2` | **Milestone PR + demo: Stay informed + topic hubs** (Thu 10 Dec) | `IN REVIEW` | `F2-7`–`F2-12` | #49 | 2026-12-17 | |
| `F2-13` | M3 · My Home page + sidebar | `IN REVIEW` | `F2-M2` | #50 | 2026-12-17 | |
| `F2-14` | M3 · `MyHomeSummary` for the landing widget | `IN REVIEW` | `F2-13` | #50 | 2026-12-17 | |
| `F2-15` | M3 · Test cases added to the workbook | `IN REVIEW` | `F2-13` | #50 | 2026-12-17 | |
| `F2-16` | M3 · E5 end-to-end acceptance test | `TODO` | `F2-13` | | | |
| `F2-M3` | **Milestone PR + demo: My Home** (Mon 14 Dec) | `IN REVIEW` | `F2-13`–`F2-16` | #50 | 2026-12-17 | |
| `F2-17` | Update RTM for E5; join `P3-INT` | `IN REVIEW` | `F2-M3` | #50 | 2026-12-17 | |

## 7. Implementation notes

Add a dated note when a task changes the design.
