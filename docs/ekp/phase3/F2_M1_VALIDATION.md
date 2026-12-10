# F2-M1 PR #47 corrective validation

- Baseline: uploaded synchronized source archive dated 2026-12-09; live Git ancestry must be verified locally.
- Shared watch provider on repository and department pages; topic/term target checks no longer scan documents. Document ACL remains enforced.
- Repository and document controls aligned with existing styles; Personal Discovery uses app modal/toast components.
- F2-6: E5-01–E5-19 added to the repository's canonical `docs/ekp/qa/EKP_E2E_Test_Plan_11_30_2026.xlsx`, with all tester statuses Not run.
- Run `npm run ekp:f2:test` (includes `--experimental-vm-modules`). Existing 14 tests plus three regression tests passed in the isolated source environment. Tests mock database/authentication; shared provider test is static, not a browser network measurement.
- Local ESLint, production build and core authenticated acceptance completed. Remaining live acceptance limitations are documented below. Temporary STO QA records were used; no database migrations performed.
- Deferred to F2-M2 per reviewer: guest in-app notification delivery and cross-org saved-search name uniqueness.
- PR #47 is open and not draft. Final commit and push must be performed by the authorized owner.

## Final review regression - 2026-12-09

### Verified

- F2 automated regression: 17 passed, 0 failed.
- Prisma client generation, ESLint (exit code 0), and production build passed.
- Saved-search creation, listing, rename and deletion verified in the UI.
- Saved-search rerun restored the search query in the URL.
- Document follow and unfollow verified in the UI.
- Saved-search follow and unfollow verified in the UI.
- Personal Discovery layout verified in light and dark modes.
- Repository and document follow controls verified.
- One watches GET request observed on repository refresh with two document cards.
- Acceptance cases integrated into the canonical E2E workbook.
- GitHub ownership and target branch verified.
- All eight existing backup stashes preserved.

### Outstanding acceptance limitations

- Live topic-card follow/unfollow remains unverified.
- Repository request scaling with 20 or more cards remains unverified.
- Workbook verification confirmed 19 E5 cases, matching conditional formatting counts and date validation types, restored filters, and a corrected Total formula covering all 27 requirements. Exhaustive rule-level verification was not performed.
- Error-state, modal and toast visual evidence remains incomplete.
- STO document ingestion is blocked at the queued stage.
- SQS delivery was observed, but worker consumption was not observed.
- Remote worker deployment status remains unconfirmed.
- No shared worker changes or database migrations were performed.

### Deferred to F2-M2

- Separate guest email restrictions from in-app notifications.
- Resolve saved-search name uniqueness across organizations.

These limitations must remain visible during review.
Automated test success does not constitute full live acceptance.
