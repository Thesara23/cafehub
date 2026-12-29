# Stage A verification

## Result

Stage A gate: PASSED. All eleven Stage A issues are VERIFIED, and no P0 issue remains OPEN. ISS-007 is verified by a clean one-migration deploy, up-to-date status, zero-difference live schema check and the normal migration-based integration suite. The installed PostgreSQL service catalog could not be queried because its configured credentials were rejected; following the owner's explicit confirmation that no project database existed, verification used a fresh isolated cluster. No Stage B changes, commits, pushes or remote writes were made.

All evidence is from the Stage A session. No secret values are included. Application database records were not reset or modified. The local SESSION_SECRET was rotated only in git-ignored .env at that time. Phase 2A later replaced signed sessions with hashed opaque sessions, so SESSION_SECRET is no longer active configuration; current identity evidence is in CAFEHUB-STATUS.md and docs/ISSUES.md.

## Issue evidence

| Issue | Status | Proof |
| --- | --- | --- |
| ISS-001 | VERIFIED | orders.test.ts: owner settles and completes; kitchen can prepare; kitchen/waiter/customer cannot settle or complete paid handoff; HTTP kitchen settlement returns 403 |
| ISS-002 | VERIFIED | stage-a.integration.test.ts: seed twice preserves edited fixture values |
| ISS-003 | VERIFIED | environment.unit.test.ts: production, target and example-password refusals; integration production seed refuses before touching data; NODE_ENV=production npm run db:seed exits 1 |
| ISS-004 | VERIFIED | register login logout revokes copied cookie and bearer; live HTTP replay checks return 401; mobile sign-out now calls server before secure-storage deletion |
| ISS-005 | VERIFIED | repeated failures throttled; registration shares account limit; untrusted forwarded headers do not bypass IP limit; oversized bodies rejected before hashing |
| ISS-006 | VERIFIED | register login logout integration and live HTTP flow; stored password differs from input; Prisma receives name/email/hash only |
| ISS-007 | VERIFIED | Current-schema SQL replaced the two duplicate init baselines and their unapplied security delta. Fresh `migrate deploy` applied exactly one migration; status is up to date; `migrate diff --from-url ... --to-schema-datamodel ... --exit-code` reported no differences; normal `npm run test:integration` passed 26 tests with no failures or skips |
| ISS-008 | VERIFIED | cookie and bearer route matrix for OWNER, KITCHEN, WAITER, CUSTOMER and ADMIN on manage/admin/staff |
| ISS-021 | VERIFIED | membership revoked before write is denied; revocation committed after transaction starts prevents its write; menu writes also lock membership in their transaction |
| ISS-035 | VERIFIED | kitchen/waiter/customer denial tests replace the old kitchen handoff success assertion |
| ISS-052 | VERIFIED | local secret rotated and git check-ignore returns .env; startup smoke refuses missing/short values; example rejection covered by unit tests |

Supporting infrastructure requirements ISS-036 and ISS-038 are also verified: missing/non-test targets fail rather than skip, and each order test creates independent fixtures. Other issue statuses remain unchanged.

## Commands and exact result summaries

Commands below omit environment values. TEST_DATABASE_URL always points to the isolated local test database.

| Command/check | Result |
| --- | --- |
| installed PostgreSQL catalog query | Not available: configured and passwordless local authentication attempts failed; owner confirmed no project database, so a separate fresh cluster was used |
| pre-consolidation `prisma migrate deploy` | Exit 1: P3018 / SQLSTATE 42710, duplicate Role (reproduced before replacing the baselines) |
| npm ci --offline --no-audit --no-fund --cache work/npm-cache | Exit 1: ENOTCACHED for a locked package |
| npm ci --no-audit --no-fund --cache work/npm-cache (approved network) | Exit 0: added 198 packages in 1m |
| prisma generate (approved engine download) | Exit 0: Generated Prisma Client (v6.19.3) |
| disposable PostgreSQL initdb | Initialized an isolated loopback-only cluster; installed PostgreSQL service was not touched |
| post-consolidation `prisma migrate deploy` on `cafehub_test_iss007` | Exit 0: exactly one migration applied |
| post-consolidation `prisma migrate status` | Exit 0: database schema is up to date; one migration found |
| `prisma migrate diff --from-url ... --to-schema-datamodel ... --exit-code` | Exit 0: No difference detected |
| `npm run db:seed`, edit seeded café, run seed again | Both seeds succeeded; edited value survived |
| npm run typecheck | Exit 0: tsc --noEmit |
| npm run lint | Exit 0: tsc --noEmit. This existing script is a typecheck, not ESLint |
| npm test, final | Test Files 1 passed (1); Tests 11 passed (11) |
| pre-consolidation normal `npm run test:integration` | Exit 1: duplicate Role baseline (historical failure, fixed by ISS-007 consolidation) |
| post-consolidation normal `npm run test:integration` | Test Files 2 passed (2); Tests 26 passed (26); 0 failed; 0 skipped; runner reset and applied the single migration |
| final `prisma migrate status` and live drift check after integration | Up to date; one completed migration; no difference detected |
| disposable database cleanup | Dropped `cafehub_test_iss007`; isolated cluster stopped and removed |
| npm run build, final | Exit 0: Compiled successfully; Finished TypeScript; Generating static pages (17/17) |
| node scripts/stage-a-smoke.mjs, final | Exit 0; four PASS lines below |
| integration runner with missing target | Refused: true |
| integration runner with non-test target | Refused: true |
| NODE_ENV=production npm run db:seed against disposable target | Exit 1: Development seed refused or failed; no credentials logged |
| git check-ignore .env | .env |
| git diff --check | Exit 0; line-ending notices only |

Historical HTTP/startup results follow. The current `scripts/stage-a-smoke.mjs` checks the production email guard only.

- PASS startup refuses missing SESSION_SECRET
- PASS startup refuses short SESSION_SECRET
- PASS HTTP register/login/protected/logout/replayed bearer and cookie denied
- PASS HTTP kitchen settlement returns 403

Final automated suite counts: 37 executed, 37 passed, 0 failed, 0 skipped (11 unit + 26 PostgreSQL). The 26 PostgreSQL tests ran after the single migration was applied by the normal integration runner, not with `--schema-only`. This excludes four smoke assertions and intentional negative configuration probes.

Earlier checks: first unit run had 9 passes and 1 failure from a test incorrectly using an undefined default; corrected the test. First integration run had 19 passes and 1 failure because tsx could not query Windows user information in the sandbox; extracted the seed function and tested it directly, then verified the CLI production refusal separately. Intermediate runs passed 20 and then 25 integration tests. These are superseded, not added to final counts.

Red/green proof: temporarily substituted the original committed orders.ts only, ran the kitchen-denial regression, and restored the working file in finally. Baseline: exit 1, 1 failed / 24 filtered skips. Fixed: exit 0, 1 passed / 24 filtered skips. The full final suite has no skips. Other new tests were run on the fixed implementation; separate pre-fix executions were not recorded for every individual issue.

Verification used the earlier failing duplicate-migration run as a regression signal, then re-ran deploy, status, drift, seed preservation and the full integration suite after consolidation. The resulting migration-based gate passed.

## Migration decision and human action

The owner confirmed no CaféHub database existed before this work. The installed PostgreSQL service could not be listed because local authentication failed, so it was left untouched. A new isolated local cluster contained only PostgreSQL's default database before `cafehub_test_iss007` was created. Both old init folders and the unapplied `20261221000000_stage_a_security` folder were removed only after the owner confirmed no database had applied them. Their full current schema, including `User.sessionVersion` and `AuthRateLimit`, is in `20261224171817_init`, generated by `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`. The migration lock file hash was unchanged.

Baseline comparison: `20261220120000_init` (8,790 bytes) is the later Prisma-formatted copy of the pre-security schema; `20261212000000_init` (7,745 bytes) is a redundant duplicate. Both define the same 44 core schema objects, and neither has `User.sessionVersion` or the `AuthRateLimit` table. Those two additions existed only in the unapplied 268-byte Stage A migration. The generated current-schema baseline is 8,801 bytes and includes both additions.

No human action remains for ISS-007 or ISS-053. `DATABASE_URL` and `TEST_DATABASE_URL` name `cafehub_dev` and `cafehub_test` in ignored `.env`. The installed service accepts both connections; `cafehub_dev` has one applied migration, reports up to date and has no schema drift. The development seed completed once and the database contains two seeded cafés and seven users. Production mode refused the seed as required. No user data was reset. Phase 2A now requires a production EmailSender provider adapter and configuration before production startup.

## Local database connectivity follow-up

`.env.example` names `DATABASE_URL`, `TEST_DATABASE_URL` and `CAFEHUB_SEED_PASSWORD`. `.env` is ignored, and its two database targets are distinct and named `cafehub_dev` and `cafehub_test`; URL contents are intentionally not recorded. Windows service `postgresql-x64-16` is running. Read-only probes to both targets succeeded on PostgreSQL 16.16. `cafehub_dev` received one migration, status is up to date and a live drift check found no differences. The development seed ran once; aggregate verification found 2 cafés and 7 users. The production seed CLI refused before database access.

The integration runner requires a loopback test database and assigns `DATABASE_URL` from `TEST_DATABASE_URL` before starting Prisma or Vitest. I ran it with the real `cafehub_dev` `DATABASE_URL` and `cafehub_test` `TEST_DATABASE_URL`; Prisma identified `cafehub_test`, applied the single migration, and the suite passed 26 tests with zero failures or skips. Status and drift checks passed; the integration runner reset only `cafehub_test`, and `cafehub_dev` was untouched by the suite. The updated unit suite passed 13 tests. This found no route for integration resets to target `cafehub_dev`; no new P0 issue was opened. Existing ISS-054 remains the unrelated P2 rate-limit-retention finding.

## Reviews

Installed Caveman and Ponytail skills were read and applied by this assistant. They are instruction workflows, not independently executed scanners. Claude is absent from both tool discovery and available agent models. No external review occurred. The adversarial second pass was self-performed.

| Review lens | Finding | Disposition |
| --- | --- | --- |
| Caveman | Completion must not trust a caller-provided roles array | Accepted: domain requires OWNER for COMPLETED regardless of the passed list; settlement also requires OWNER |
| Caveman | Membership read outside the transaction permits revocation races | Accepted: parameterized FOR UPDATE on the transaction client; concurrent committed revocation test; menu writes use the same lock |
| Caveman | JWT logout must reject copied bearer and cookie tokens | Accepted: persisted session version and logout increment; old unversioned tokens are rejected |
| Caveman | Client forwarded IP headers could bypass auth limits | Accepted: only explicit trusted proxy mode reads forwarded IP; default shared conservative bucket ignores spoofed values |
| Caveman | Mobile sign-out still left tokens valid | Accepted: server logout now precedes secure-storage removal; native device interaction itself was not tested |
| Caveman | Duplicate baseline cannot be repaired with an unrelated later migration | Accepted: after explicit owner confirmation of no applied database, replace all unapplied migration folders with one generated current-schema baseline; fresh deploy and drift checks pass |
| Ponytail | Seed subprocess test hit Windows runtime issues | Accepted: callable seed function keeps production logic shared with integration tests; CLI still tested separately |
| Ponytail | Rewritten tests must not drop historical order invariants | Accepted: restored isolated scope, duplicate checkout, price-conflict, snapshot and concurrency checks |
| Ponytail | Startup import of node:crypto triggered Edge instrumentation warning | Accepted: dynamically import validation only for the Node.js runtime |
| Self-performed adversarial pass | All-device revocation may be broader than a single-device logout | Accepted as secure default in ADR-0001; deliberate, documented behavior |
| Self-performed adversarial pass | Rate-limit rows accumulate over windows | Logged as ISS-054; no unrelated maintenance feature added |
| Self-performed adversarial pass | No proof was obtained for every test failing against old code | Recorded explicitly; only the kitchen regression has separate red/green execution evidence |

## Changed files

| File | Reason |
| --- | --- |
| .env (ignored, local only) | Stage A rotated SESSION_SECRET without disclosure; Phase 2A no longer uses it |
| .env.example | Document distinct development and test database targets |
| README.md | Explain permitted development database naming |
| instrumentation.ts | Stage A checked session configuration; Phase 2A refuses production without a provider |
| src/lib/environment.ts | Stage A secret/seed/test-target guards; Phase 2A retains seed and disposable-target guards |
| src/lib/auth.ts | Session version signing/checks and revocation; cookie and bearer handling |
| src/lib/auth-request.ts | Streamed auth-body limit and PostgreSQL account/IP throttling |
| src/lib/access.ts | Transaction-bound membership row lock |
| src/lib/orders.ts | OWNER-only payment/handoff and transactional authorization |
| src/app/api/auth/login/route.ts | Shared validation/body limit/throttling and versioned login |
| src/app/api/auth/register/route.ts | Strip password before Prisma and apply shared controls |
| src/app/api/auth/logout/route.ts | Pass Request and revoke server sessions |
| src/app/api/cafes/[id]/manage/route.ts | Bearer authentication and transaction-bound owner check |
| src/app/api/admin/cafes/[id]/verify/route.ts | Pass Request for bearer authentication |
| src/app/api/staff/orders/route.ts | Pass Request for bearer authentication |
| mobile/App.js | Revoke session on mobile sign-out |
| prisma/schema.prisma | Add session version and rate-limit store |
| prisma/migrations/20261224171817_init/migration.sql | Single baseline generated from the current Prisma schema; replaces the two duplicate init migrations and unapplied security delta |
| prisma/fixtures.ts | Callable guarded create-only development fixtures |
| prisma/seed.ts | Seed CLI wrapper with sanitized failure output |
| src/lib/environment.unit.test.ts | Secret, seed and database guard regressions |
| src/lib/orders.test.ts | Independent fixtures and authority/race/invariant regressions |
| src/lib/stage-a.integration.test.ts | Auth, route transport, limits and seed regressions |
| vitest.config.ts | Unit suite selection |
| vitest.integration.config.ts | Mandatory disposable database guard and PostgreSQL suite |
| package.json | typecheck and test:integration scripts |
| scripts/test-integration.mjs | Guard/reset/migrate/test runner with explicit blocked-history fallback |
| scripts/stage-a-smoke.mjs | Current production email guard smoke check. The HTTP checks above are historical. |
| docs/DECISIONS/ADR-0001-stage-a-security.md | Secure defaults, lock ordering and migration block |
| docs/TESTING_STAGE_A.md | Disposable PostgreSQL provisioning and safe test commands |
| docs/ISSUES.md | Statuses, verification column and new findings |
| docs/VERIFICATION_STAGE_A.md | This evidence record |

Pre-existing untracked planning documents, next-env.d.ts and output bundles were preserved. Generated install/build outputs and ignored test-cluster data are not feature changes.

## New issues and remaining limits

ISS-053: VERIFIED after successful connections, `cafehub_dev` migration deploy/status, a no-difference drift check and one successful development seed.
ISS-054: rate-limit rows have no expiry maintenance yet; schedule retention after this scope.

No production migration, device build, native device test or live deployment was claimed. No user application data was deleted. The disposable `cafehub_test_iss007` database was dropped and its isolated cluster files removed. The installed PostgreSQL service was not modified. Temporary test API processes were stopped by the smoke script.
