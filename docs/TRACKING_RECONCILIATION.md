# Tracking reconciliation

Counts are static declarations, not new test results. Execution evidence remains VERIFICATION_PHASE_2B.md: 14 unit and 58 integration passed, zero skipped.

| File | Direct declarations | Parameterized declarations | forEach sites |
|---|---:|---:|---:|
| src/lib/environment.unit.test.ts | 4 | 2 | 0 |
| src/lib/identity-extras.integration.test.ts | 11 | 0 | 0 |
| src/lib/identity-fix.integration.test.ts | 4 | 0 | 0 |
| src/lib/identity-fix.unit.test.ts | 2 | 0 | 0 |
| src/lib/identity.integration.test.ts | 15 | 0 | 0 |
| src/lib/identity.unit.test.ts | 3 | 0 | 0 |
| src/lib/orders.test.ts | 10 | 1 | 0 |
| src/lib/stage-a.integration.test.ts | 6 | 2 | 0 |

Test names at 2867bc1 absent now:
- src/lib/identity.integration.test.ts: registers with Argon2id, returns no credentials, and hides duplicate email

Generated cases expand loops or parameter tables; raw declaration counts do not equal executed cases.

## Untracked files

- `docs/DECISIONS/ADR-0003-phase-2a-defect-contracts.md`: Verification or architecture record.
- `docs/DECISIONS/ADR-0004-phase-2b-identity-extras.md`: Verification or architecture record.
- `docs/VERIFICATION_PHASE_2A_FIX.md`: Verification or architecture record.
- `docs/VERIFICATION_PHASE_2B.md`: Verification or architecture record.
- `outputs/Push-CafeHub.ps1`: Local repository push helper.
- `prisma/migrations/20261226030000_identity_email_uniqueness/migration.sql`: Append-only schema migration.
- `prisma/migrations/20261226040000_phase2b_identity_extras/migration.sql`: Append-only schema migration.
- `src/app/account/identity-extras.tsx`: Identity presentation or response helper.
- `src/app/api/account/delete/confirm/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/delete/request/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/export/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/google/link/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/preferences/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/two-factor/confirm/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/two-factor/disable/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/two-factor/setup/route.ts`: Identity HTTP endpoint.
- `src/app/api/account/two-factor/status/route.ts`: Identity HTTP endpoint.
- `src/app/api/auth/google/callback/route.ts`: Identity HTTP endpoint.
- `src/app/api/auth/google/start/route.ts`: Identity HTTP endpoint.
- `src/app/api/auth/google/status/route.ts`: Identity HTTP endpoint.
- `src/app/api/auth/two-factor/verify/route.ts`: Identity HTTP endpoint.
- `src/app/delete-account/page.tsx`: Identity presentation or response helper.
- `src/app/forgot-password/recovery-notice.tsx`: Identity presentation or response helper.
- `src/lib/identity-extras.integration.test.ts`: Automated regression coverage.
- `src/lib/identity-fix.integration.test.ts`: Automated regression coverage.
- `src/lib/identity-fix.unit.test.ts`: Automated regression coverage.
- `src/lib/identity/extras-repository.ts`: Identity domain implementation.
- `src/lib/identity/extras-service.ts`: Identity domain implementation.
- `src/lib/identity/google-oauth.ts`: Identity domain implementation.
- `src/lib/identity/messages.ts`: Identity domain implementation.

## Count reconciliation

The raw regex falsely counted the word test followed by a parenthesis inside a test title; AST/source inspection confirms 11 direct Phase 2B declarations. Unit cases: environment 4 direct + 2 + 3 parameter cases = 9; identity 3; identity-fix 2 = 14. Integration: extras 11; fix 4; identity 15; orders 10 direct + 3 parameter cases = 13; Stage A 6 direct + 2 + 7 parameter cases = 15; total 58. No forEach-generated tests exist. The absent baseline registration title was renamed to registers with Argon2id, returns no credentials, and reports a generic duplicate error under the owner-approved contract; it was not removed.

## Issue disposition

39 OPEN, 0 BLOCKED, 22 VERIFIED. No further full issue closure is supported by later verification records: ISS-033 and ISS-037 are partially addressed but retain wider UI, mobile, browser or CI requirements. Existing verified identity/config fixes already have evidence. No issue status changed.

## Git hygiene

Both generated files were already ignored and untracked; no index removal needed. .env and outputs/*.zip remain ignored. No application, assertion or migration changes; no tests rerun.

The untracked inventory above is grouped by path prefix (docs, outputs, prisma, src/app, src/lib); this reconciliation document itself is also untracked documentation.
