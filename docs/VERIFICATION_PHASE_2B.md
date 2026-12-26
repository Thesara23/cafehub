# Phase 2B verification

## Result

Original Phase 2B automated checks and local migrations passed. The owner has since confirmed real Google sign-in works for the owner test account. This is owner-reported evidence, not a new manual run by this agent. The original full sign-in/account/sign-out manual sequence remains incompletely recorded; new-visitor Google sign-up still requires manual confirmation. Production email delivery remains blocked. Tests use mocked Google endpoints.

## Feature status

| Feature | Status | Evidence |
| --- | --- | --- |
| Google web OAuth protocol | VERIFIED | Mocked token endpoint/JWKS tests cover PKCE, state mismatch, nonce mismatch, signature, issuer, audience, and expiry. New Google accounts inherit verification only from Google's signed claim. Matching password emails are not auto-linked. |
| Google sign-in with a real test account | VERIFIED (owner report) | Owner confirmed sign-in works in the Google sign-up task. No new manual sign-up or sign-out check is claimed. |
| Google account linking | VERIFIED | Wrong password is rejected; password re-entry starts linking; a successful link is persisted; a provider subject linked to another user is rejected. |
| TOTP and recovery codes | VERIFIED | Local-password accounts pass setup URI/secret confirmation, ten hashed recovery codes, one-use recovery, replay rejection, password-plus-code disable, pending-session denial, per-account throttling, and web/mobile second-step login integration checks. Google-only accounts must first establish a local password. |
| Account deletion | VERIFIED | Confirmation is required and single-use; sole ownership is blocked with caf√© names; success anonymizes the account, downgrades platform role, clears identity material, and revokes sessions. Development/test email is injected or redacted. |
| Own-data export | VERIFIED | Integration check confirms own-order isolation, no exported authentication material, attachment headers, and 24-hour limit. |
| Preferences | VERIFIED | GET/PATCH pass; non-boolean values and unknown fields return 400. Only email notifications and marketing are stored. |
| Production email delivery | BLOCKED | No production `EmailSender` provider is configured or implemented. Production startup continues to reject the development sender. |

## Original Phase 2B gate commands and results

| Order | Command | Result |
| --- | --- | --- |
| 1 | `npm run typecheck` | Passed. `tsc --noEmit` completed with no errors. |
| 2 | `npm run lint` | Passed. This repository's lint script runs `tsc --noEmit`. |
| 3 | `npm run build` | Passed. Prisma Client generated and Next.js compiled all routes/pages. |
| 4 | `npm run test` | 14 passed, 0 failed, 0 skipped across 3 test files. |
| 5 | `npm run test:integration` | 58 passed, 0 failed, 0 skipped across 5 test files. Runner reset only `cafehub_test` and applied all four migrations from scratch. |
| 6a | `prisma migrate deploy` | Passed against `cafehub_dev`; applied `20261226040000_phase2b_identity_extras`. |
| 6b | `prisma migrate status` | Passed against `cafehub_dev`; database schema is up to date. |
| 7 | Manual Google sign-in, account check, and sign-out | Blocked: Google configuration variables are absent from local `.env`. No real Google request was attempted. |

Local database names were checked without displaying connection strings. `DATABASE_URL` targets `cafehub_dev`; `TEST_DATABASE_URL` targets `cafehub_test`. The integration runner was the only command that reset a database.

`mobile/App.js` parsed with zero JSX diagnostics. No Expo package build or physical-device run was performed in this phase.

## Migration

Added append-only migration `prisma/migrations/20261226040000_phase2b_identity_extras/migration.sql`. It adds Google identity/OAuth transaction storage, TOTP/recovery state, deletion confirmation tokens, preference/export fields, indexes, and foreign keys. Existing migrations were not edited.

## Main files changed

- `prisma/schema.prisma` and the Phase 2B migration.
- `src/lib/identity/crypto.ts`, `extras-repository.ts`, `extras-service.ts`, and `google-oauth.ts`.
- Identity HTTP routes under `src/app/api/account/` and `src/app/api/auth/`.
- `src/lib/auth.ts`, login/account pages, `mobile/App.js`, and `.env.example`.
- `instrumentation.ts`, `README.md`, `CAFEHUB-STATUS.md`, `docs/PROJECT_MASTER.md`, `docs/ARCHITECTURE.md`, and this verification record.
- `src/lib/identity-extras.integration.test.ts` adds 11 database-backed test cases.

The existing ADR-0003 already records the owner's Phase 2A response-contract decisions. Phase 2B uses ADR-0004 to preserve unique ADR identifiers.

## Remaining owner action

Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` privately in `.env`, using the exact development callback URI `http://localhost:3000/api/auth/google/callback`. Then run the web app on port 3000 and manually sign in with the real Google test account, confirm the account page, and sign out. Keep the 32-byte `CAFEHUB_IDENTITY_ENCRYPTION_KEY` stable; never paste credentials or tokens into chat or docs.

No Phase 3 work started.

## Google sign-up follow-up

Step 1 inspection found that `src/lib/identity/google-oauth.ts:153` already creates a user in `complete()` when no linked subject or existing email is found; the duplicate-email decision is at line 151. Before this follow-up, register had no Google button and login already had one. The callback already established the session and redirected to `/account`.

Register now presents the shared Google action above the email fields with an email divider. Both pages use neutral callback messages and the same start/callback. No mode hint, schema change, migration, commit or push is needed. New Google users receive a random deliberately unsupported password-hash format; password authentication always refuses it. Existing null-password provider accounts remain compatible. New unverified emails remain unverified, preserving the existing test contract. Password-first explicit linking remains mandatory for an existing verified email. ADR-0005 documents the authenticated-email disclosure decision.

Added callback integration cases:

- Google signup callback creates a user, an unusable password hash and a session
- Google callback refuses an existing password email without creating a user or session
- Google callback signs in a linked user without duplicating the account
- Google cancellation returns neutral feedback without a session

Existing tests retained: unverified Google users remain unverified; state, nonce, issuer, signature, expiry, and audience mismatches reject. All token/JWKS requests use mock endpoints in these tests.

The first build attempt stopped on Windows EPERM while the existing development server held Prisma's DLL. That attempt did not run subsequent commands. The identified CafÈHub development server was stopped to release the library before rerunning the ordered gate.

### Google sign-up gate results

Executed in the requested order after releasing the Prisma DLL:

| Command | Exact result summary |
| --- | --- |
| npm run typecheck | Exit 0; tsc --noEmit, no errors |
| npm run lint | Exit 0; tsc --noEmit, no errors |
| npm run build | Exit 0; Prisma generated; Next.js compiled successfully; 39/39 pages generated |
| npm run test | 3 files passed; 14 executed, 14 passed, 0 failed, 0 skipped |
| npm run test:integration | 5 files passed; 62 executed, 62 passed, 0 failed, 0 skipped; cafehub_test only, all 4 existing migrations applied |
| prisma migrate status | cafehub_dev: 4 migrations; database schema is up to date |

The integration count increased from 58 to 62 because four new callback tests were added. All earlier tests and assertions are retained. The existing Google protocol regression covers state, nonce and audience rejection; the existing unverified-email test still passes. No new or edited migration was needed. Google sign-up automated gate: PASSED. Manual new-visitor sign-up has not been confirmed by the owner. No Stage B or Phase 3 work started.

## Google tokeninfo verification follow-up

ADR-0006 makes `tokeninfo` the default and retains JWKS as the `GOOGLE_ID_TOKEN_VERIFY_MODE=jwks` rollback. The callback delegates verification through the verifier interface. Tokeninfo responses are never cached. The request uses HTTPS, a five-second timeout, and `cache: no-store`; a non-200 response, malformed/error-bearing response, or failed local claim check returns `INVALID_ID_TOKEN`. Tokeninfo logs contain only status or error class. No request URL, ID token, or provider response body is sent to the logger.

Automated tokeninfo coverage uses mocked fetches only. It covers valid claims, HTTP 400 and 401, error-bearing responses, wrong audience/issuer/expiry/nonce/authorized party, future `iat`, timeout handling, the existing unverified-account rule, and logging redaction. The JWKS selection test confirms the rollback mode calls the mock JWKS endpoint. Existing state, nonce, signature, signup, sign-in, and linking assertions remain in place.

### Tokeninfo gate results

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed; `tsc --noEmit` completed with no errors. |
| `npm run lint` | Passed; the lint script runs `tsc --noEmit`. |
| `npm run build` | Passed; Prisma Client generated and Next.js compiled and generated 39/39 pages. |
| `npm run test` | 3 files passed; 22 passed, 0 failed, 0 skipped. |
| `npm run test:integration` | 5 files passed; 75 passed, 0 failed, 0 skipped. The guarded runner reset only `cafehub_test` and applied its four existing migrations. |
| `npx prisma migrate status` | `cafehub_dev` is up to date; 4 migrations found. No migration was added or changed. |

The unit count increased from 14 to 22 for mode configuration coverage. The integration count increased from 62 to 75 for tokeninfo validation, timeout, logging, unverified-email, and JWKS-mode coverage. No existing test assertion was removed or weakened.

Live Google sign-in using tokeninfo on the current network remains **BLOCKED pending owner confirmation**. Codex did not call a real Google endpoint. The prior owner-reported sign-in result predates this verifier change and does not verify the tokeninfo path.

## Development email outbox follow-up

ADR-0007 records the development-only file outbox. The sender appends one JSONL entry per message to `dev-mail/outbox.jsonl` with a UTC timestamp, recipient, subject, purpose, and full link. Console output remains redacted. The outbox path is ignored by Git; production never writes it. Tests use temporary directories and do not read, write, or clear the repository outbox.

### Manual identity email checks

1. Run the web app with `NODE_ENV=development`; leave `EMAIL_SENDER_MODE` unset or set it to `outbox`.
2. Register a local test account to trigger verification mail.
3. Visit the forgot-password page and submit that account email to trigger password-reset mail.
4. Sign in, open Account, and request account deletion to trigger deletion mail.
5. Run `npm run mail:tail` to identify the latest five records. It deliberately masks each token, so it cannot produce a clickable full link. Open `dev-mail/outbox.jsonl` privately in a local editor to use a full link; never paste or log its contents.
6. Run `npm run mail:clear` to empty the file after testing. This removes local copies only. Database tokens remain valid until used or expired, and any copy saved elsewhere remains usable during that period.

### Outbox verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed; no TypeScript errors. |
| `npm run lint` | Passed; this script runs `tsc --noEmit`. |
| `npm run build` | Passed; Prisma Client generated and Next.js built all 40/40 static pages. |
| `npm run test` | 4 test files passed; 28 passed, 0 failed, 0 skipped. |
| `npm run test:integration` | 5 test files passed; 78 passed, 0 failed, 0 skipped. The guarded runner used `cafehub_test` only and applied its four existing migrations. |
| `npx prisma migrate status` | `cafehub_dev` is up to date; 4 existing migrations found. |
| `git check-ignore -v dev-mail/outbox.jsonl` | Passed; `.gitignore` rule `dev-mail/` applies. |

The six new outbox unit tests verify JSONL writes in a temporary directory, production refusal/no-write, accepted development mode, unknown-mode startup refusal, redacted tail output, and clearing. No database schema or migration changed.
