# Signup roles, approval, and control panel verification

## Result

**Gate: PASSED.** Phase 3 was not started. No commit or push was made.

## Changes

- Signup now requires `CUSTOMER` or `CAFE_OWNER`; password and Google signups create pending applications.
- Pending and rejected accounts are blocked by server guards; rejection reasons are shown on the status page.
- Approved owners can create private café drafts; customer ordering remains CUSTOMER-only.
- Google signup waits for role choice; web and mobile use the same approval API.
- Password fields support accessible show/hide on web and mobile.
- `/admin` renders permission-scoped applications, user, café, moderation, audit, and justified-order tools.
- Message support is a guarded `501` placeholder with a disabled notice; platform settings remain a placeholder.
- The development grant command repaired the owner account to `ADMIN`, `APPROVED`, and eight active permissions.
- `20261227020000_account_approval` adds approval status, requested role, and application records; earlier migrations were unchanged.
- Changed files are in the identity, account-approval, platform-admin, mobile, web-route, test, and documentation modules.

## Guards and tests

- `requireApprovedUser` runs before requested-role, café-membership, and platform-permission checks.
- Every admin API checks `ADMIN` plus its exact active permission; `/admin` hides sections without that permission.
- `requires a requested role and keeps new accounts pending until approval`
- `allows a pending user to change password without enabling customer routes`
- `Google signup callback waits for role choice, then creates a pending user and session`
- `requires applications.review and approves or rejects applications with audited decisions`
- `creates all eight grants once and records one system grant audit row`
- `reports existing partial grants unchanged without repair, then repairs role and permissions idempotently`
- `renders no admin sections when the user has no platform permissions`
- `renders only the section whose permission was granted`
- `shows the unavailable messages notice without an action control`
- Unit: 5 files, 30 passed. Integration: 8 files, 158 passed, 0 failed, 0 skipped.

## Gate

| Command | Result |
|---|---|
| `npm run typecheck` | PASS, exit 0 |
| `npm run lint` | PASS, exit 0 (`tsc --noEmit`) |
| `npm run build` | PASS, Next.js production build |
| `npm run test` | PASS, 30 passed |
| `npm run test:integration` | PASS on `cafehub_test`, 158 passed, 0 skipped; seven migrations applied from scratch |
| `npx prisma migrate status` | PASS on `cafehub_dev`; seven migrations found, up to date |

The owner account in `cafehub_dev` was read back as `platformRole=ADMIN`, `approvalStatus=APPROVED`, with 8 active permissions. No café membership was changed.

Live Google sign-in was not run; Google callback tests use mocked provider responses. `mobile/App.js` JSX parsing passed; no signed mobile build was produced.
