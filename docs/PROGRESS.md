# CaféHub progress

Statuses require recorded gate evidence. Earlier numeric labels incorrectly called identity Phase 3; named phases below supersede that mapping.

| Phase | Status | Evidence and gate |
|---|---|---|
| 0 | IN_PROGRESS | PROJECT_MASTER.md records inspection; no explicit Phase 0 passed-gate verification document exists. |
| 1 | DONE | VERIFICATION_STAGE_A.md: Stage A gate PASSED. |
| 2A | DONE | CONFIG_CLEANUP.md: all pre-commit checks passed, 12 unit and 43 integration tests. |
| 2A-fix | DONE | VERIFICATION_PHASE_2A_FIX.md: Gate PASSED for automated and live HTTP checks. |
| 2B | DONE | VERIFICATION_PHASE_2B.md: automated gate passed; owner confirmed manually: email verification, reset, deletion, TOTP, export. |
| Stage B | DONE | VERIFICATION_STAGE_B.md records the order-integrity gate; current cash/rejection/receipt rules are documented in ADR-0008. Receipt-list route coverage is not included in that verification. |
| Receipt access follow-up | IN_PROGRESS | Owner completed-order links exist; individual receipt reads allow OWNER/MANAGER. Café receipt-list API and manager UI are implemented. The verification for this follow-up is separate from Stage B. |
| 3 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 4 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 5 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 6 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 7 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 8 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 9 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 10 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |
| 11 | TODO | PROJECT_MASTER.md backlog; no completed gate evidence. Phase 3 has not started. |

## Phase 3 preparation

- [x] **Owner account and profile section — DONE.** Profile and owner setup code passed its automated gate in `VERIFICATION_PROFILE.md`. The owner-provided existing account was repaired as platform `ADMIN`; café memberships were not changed. Phase 3 has not started.
- [x] **Signup role approval and control panel — DONE.** `VERIFICATION_CONTROL_PANEL.md` records all six gate checks passed, 30 unit tests passed, and 158 integration tests passed with 0 skipped. Phase 3 has not started.
- [x] **Access matrix and role enforcement — DONE.** `ACCESS_MATRIX.md` and `DECISIONS/ADR-0013-role-access-matrix.md`; typecheck, lint, build, 40 unit tests, 179 integration tests (0 skipped), and `cafehub_dev` migration status all passed. Phase 3 has not started.
