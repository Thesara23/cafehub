# Configuration warning cleanup

This change addresses the Prisma 6.19.3 and Vitest/Vite configuration warnings only. No application behavior or existing test assertions changed. Three focused integration tests were added because the requested coverage checks were not present.

## Root causes and changes

- The root `package.json` had no `type` field. The root Vitest configuration and `src/lib/environment.ts` use ESM. Authored Node scripts use `.mjs`; the Windows preload is explicitly `.cjs`. The mobile app is under its own `mobile/package.json` boundary. The root package is now ESM, and the mobile package setting is unchanged.
- `vitest.integration.config.ts` imported the TypeScript environment module without an extension. It now uses the explicit `.ts` extension, supported by `allowImportingTsExtensions` with the existing `noEmit` setting.
- The integration output previously showed the Vite diagnostic adjacent to Prisma's generated-client messages because the runner inherits child output streams. With the diagnostics removed, final output is line-separated; no client-generation output corruption reproduced.

## Files changed

| File | Change |
| --- | --- |
| `prisma.config.ts` | Added explicit schema, migrations directory, seed command, and `DATABASE_URL` datasource configuration; loads `.env` without displaying it. |
| `package.json` | Added root `type: module` and direct `dotenv` development dependency; removed deprecated `prisma` configuration. |
| `package-lock.json` | Recorded the direct `dotenv` development dependency using its already locked package. |
| `vitest.integration.config.ts` | Made the ESM TypeScript import explicit for Vite's native config loader. |
| `tsconfig.json` | Enabled TypeScript import paths ending in `.ts`; `noEmit` remains enabled. |
| `src/lib/identity.integration.test.ts` | Added coverage for mobile bearer logout, case-insensitive email uniqueness, and all-device password-reset revocation. |
| `docs/ISSUES.md` | Recorded ISS-055 through ISS-058 as VERIFIED with their evidence. |

## Coverage checks

| Behavior | Result |
| --- | --- |
| Mobile bearer logout and other-device behavior | Added `revokes every device session when logout uses a mobile bearer token`. This matches the documented all-device logout rule in ADR-0001 and ADR-0002. |
| Case-insensitive email uniqueness | Added `treats email addresses that differ only by case as the same account`. |
| Reset revokes every session | Added `password reset revokes sessions on every device`. |

## Verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed. |
| `npm run lint` | Passed; this project script runs `tsc --noEmit`. |
| `npm run build` | Passed. |
| `npm test` | 2 test files passed; 12 tests passed. |
| `prisma migrate status` | `cafehub_dev`: 2 migrations found; database schema is up to date. |
| `prisma generate` | Generated Prisma Client v6.19.3 successfully. |
| `npm run db:seed` | Development seed completed against `cafehub_dev`. |
| Production-mode `npm run db:seed` | Refused before writes, preserving ISS-003 behavior. |
| `npm run test:integration` | Applied both migrations after resetting only `cafehub_test`; 3 test files passed, 43 tests passed, 0 failed, 0 skipped. |

The four reported issues are gone: Prisma's package.json deprecation, ESM-as-CommonJS warnings, the Vite native-loader notice, and the joined Prisma/Vite output line. The final production build still reports an unrelated Next.js warning that it ignored a parent-directory `package-lock.json` outside the repository; the repository's own lockfile remains in place. No database URL, password, or other secret is included here.


## Repository and pre-commit verification

The application source is its own Git repository at C:/Users/hp/Documents/Codex/2026-12-12/caf-hub-build-a-multi-caf. The chat workspace C:/Users/hp/Documents/ChatGPT/cafe holds documents, not this application. Git history already exists (HEAD 0af7681), so this is preparation of the current changes rather than the repository's first commit. No parent .git was found. The only parent lockfile found was C:/Users/hp/package-lock.json (2,268 bytes); it was left untouched.

next.config.ts now sets outputFileTracingRoot and turbopack.root to the project root using import.meta.url. The first scopes server dependency tracing; the second prevents Turbopack inferring a workspace from the parent lockfile. npm run build no longer prints the lockfile warning.

The root package is ESM. Every authored JavaScript module outside node_modules, .next and mobile is listed below:

- scripts/seed-dev.mjs — ESM.
- scripts/stage-a-smoke.mjs — ESM.
- scripts/test-integration.mjs — ESM.
- scripts/tsx-windows-user.cjs — CommonJS format; loaded via NODE_OPTIONS by scripts/seed-dev.mjs for the Windows tsx workaround.

npm run dev started on unchanged port 3000, reported Ready in 3.7s, and was observed for 20 seconds before its spawned process tree was stopped. No module-loading error appeared.

All pre-commit commands ran in order: typecheck passed; lint (tsc --noEmit) passed; build passed; unit tests 2 files/12 passed; migration status on cafehub_dev reported 2 migrations and up to date; integration reset only cafehub_test, applied both migrations, and passed 3 files/43 tests with 0 failed and 0 skipped.

### Test declaration inventory

| File | Direct it/test declarations | Parameterized it.each declarations |
| --- | --- | --- |
| src/lib/environment.unit.test.ts | 4 | 2 |
| src/lib/identity.unit.test.ts | 3 | 0 |
| src/lib/identity.integration.test.ts | 15 | 0 |
| src/lib/orders.test.ts | 10 | 1 |
| src/lib/stage-a.integration.test.ts | 6 | 2 |

No .skip, .todo or .only test/suite modifiers were found. Parameterized declarations expand into multiple executed tests. The immediately preceding cleanup report established 43 integration and 12 unit tests; those totals are unchanged. Git HEAD predates the untracked Phase 2A test files, so it is not a suitable before-cleanup snapshot. No test assertions were changed in this preparation.

### Proposed commit inventory

Nothing is staged (0 files). The following 74 working-tree changes are candidates for the owner to review and stage; deleted paths represent deletions:

- .env.example
- .gitignore
- CAFEHUB-STATUS.md
- README.md
- docs/ARCHITECTURE.md
- docs/CONFIG_CLEANUP.md
- docs/CONVENTIONS.md
- docs/DECISIONS/ADR-0001-stage-a-security.md
- docs/DECISIONS/ADR-0002-phase-2a-identity.md
- docs/ISSUES.md
- docs/PROGRESS.md
- docs/PROJECT_MASTER.md
- docs/TESTING_STAGE_A.md
- docs/VERIFICATION_STAGE_A.md
- instrumentation.ts
- mobile/App.js
- next-env.d.ts
- next.config.ts
- outputs/Push-CafeHub.ps1
- package-lock.json
- package.json
- prisma.config.ts
- prisma/fixtures.ts
- prisma/migrations/20261212000000_init/migration.sql (deleted)
- prisma/migrations/20261220120000_init/migration.sql (deleted)
- prisma/migrations/20261224171817_init/migration.sql
- prisma/migrations/20261225153546_phase2a_identity/migration.sql
- prisma/schema.prisma
- prisma/seed.ts
- scripts/seed-dev.mjs
- scripts/stage-a-smoke.mjs
- scripts/test-integration.mjs
- scripts/tsx-windows-user.cjs
- src/app/account/page.tsx
- src/app/account/password-change.tsx
- src/app/admin/page.tsx
- src/app/api/admin/cafes/[id]/verify/route.ts
- src/app/api/auth/login/route.ts
- src/app/api/auth/logout/route.ts
- src/app/api/auth/password-reset/confirm/route.ts
- src/app/api/auth/password-reset/request/route.ts
- src/app/api/auth/password/change/route.ts
- src/app/api/auth/register/route.ts
- src/app/api/auth/verify-email/request/route.ts
- src/app/api/auth/verify-email/route.ts
- src/app/api/cafes/[id]/manage/route.ts
- src/app/api/orders/[id]/route.ts
- src/app/api/staff/orders/route.ts
- src/app/forgot-password/page.tsx
- src/app/identity/token-form.tsx
- src/app/kitchen/page.tsx
- src/app/layout.tsx
- src/app/login/page.tsx
- src/app/owner/page.tsx
- src/app/register/page.tsx
- src/app/reset-password/page.tsx
- src/app/verify-email/page.tsx
- src/lib/access.ts
- src/lib/auth-request.ts
- src/lib/auth.ts
- src/lib/environment.ts
- src/lib/environment.unit.test.ts
- src/lib/identity.integration.test.ts
- src/lib/identity.unit.test.ts
- src/lib/identity/crypto.ts
- src/lib/identity/email-sender.ts
- src/lib/identity/repository.ts
- src/lib/identity/service.ts
- src/lib/orders.test.ts
- src/lib/orders.ts
- src/lib/stage-a.integration.test.ts
- tsconfig.json
- vitest.config.ts
- vitest.integration.config.ts

.env, .env.local, node_modules and .next are ignored and absent from the candidate list. Generated outputs/*.zip archives were added to .gitignore and kept locally. A scan against private values loaded silently from .env, credential-bearing database strings and private-key markers flagged 1 candidate files. This is a focused scan, not proof against every possible secret format.

Suggested commit message: Stage A and Phase 2A: security fixes, core identity, and config cleanup

No commit, push, database schema edit, or Phase 2B work was performed.

The sole scan flag was .env.example: manual structural inspection confirmed its database credentials are placeholders and no private .env value matched. No private credential file is a commit candidate. Current candidate inventory remains 74 files; staged count remains 0.
