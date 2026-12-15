# E5 traceability — review candidate

| Requirement | Implementation evidence | Acceptance |
|---|---|---|
| E5.2 | MyHome.jsx, my-home route | Six cards implemented; live data and landing integration pending |
| E5.3 | Hub.jsx, discovery-hub route | Repository vector ranking added; document tag, repository topic, facet hub, Experts and Topic Evolution links added; member/guest evidence pending |
| E5.5 | watch/events.js, watch/scan.js | Repository vector retrieval and in-app event count aggregation added; row-lock aggregation and distinct-document deduplication implemented; live concurrency and parity pending |
| E5.6 | notifications/notify.js, preferences route | Defaults and guest suppression implemented; live delivery pending |

Acceptance cases are in F2_M2_M3_ACCEPTANCE.csv. They are proposed cases, not executed evidence. Do not mark the canonical workbook verified until actual results exist. No shared database writes or migrations were performed by the candidate builder.

## Validation and release gates — 2026-12-15

23 isolated tests passed, including the burst test now included in the standard command. The six Windows technical checks passed on the preceding burst baseline. New JSX changes require lint/build validation. Live F1 access, F7 parity, notification delivery and concurrency, landing integration and E5 acceptance remain not run. The acceptance workbook review copy adds a dedicated F2 M2 M3 Acceptance tab without marking any live cases passed. Review workbook formatting before replacing the canonical file. Both migrations require reviewer approval and an isolated database before deployment.

## Final correction candidate — 2026-12-15

| Tasks | Implementation / evidence | Acceptance gate |
|---|---|---|
| F2-7–10 | Existing watch hooks, scanner, preferences; supplied Windows report: F2 23/23, P3 40/40 | Live delivery, parity and concurrency not run |
| F2-11 | discovery-hub route, Hub.jsx, nearby.mjs; f2-nearby.test.mjs 2/2 | Member/guest ACL integration not run; conservative complete-readable-corpus policy |
| F2-12, F2-15 | Canonical workbook E5-12/E5-16 and F2 acceptance tab | All new live cases not run |
| F2-13–14 | MyHome.jsx; department page widget on current org redirect destination | F1 dedicated landing route absent in snapshot; integrate with F1 when available; live navigation not run |
| F2-16–17 | Acceptance CSV/workbook and this RTM | Isolated acceptance and reviewer sign-off pending |

Prior seven technical checks apply to the supplied baseline only. New targeted tests passed; full dependency-backed build, lint, Prisma and regression suites must be run on Windows after applying. Both migrations remain unexecuted. No shared database changes performed.
