# Platform administration verification

## Result

**Historical admin-only gate: PASSED.** The owner later supplied the target account and the repair command completed in `cafehub_dev`: platform role `ADMIN`, approval status `APPROVED`, and eight active permission rows. The current signup, approval, role-gating, and control-panel gate is recorded in `VERIFICATION_CONTROL_PANEL.md`. No commit or push was made, and Phase 3 remains TODO.

## Master-prompt capability check

`CAFEHUB-MASTER-PROMPT.md` has no numbered section 24. Its administration scope is in the platform-admin role and administration sections.

| Capability | Status | Evidence |
| --- | --- | --- |
| User search | UI present | `users.manage`; audited email/name search endpoint and UI. |
| Suspend and restore users | UI present | Separate buttons, required reason, audit row, active sessions revoked on suspension, suspended login rejected. |
| Café verify/reject/suspend | UI present | Separate Verify, Reject, Suspend, and Restore buttons with a required reason. |
| Moderation queue and decisions | UI present | Open report queue and separate audited Dismiss, Hide, and Remove buttons. Decisions do not yet mutate generic target content. |
| Audit log viewer | UI present | Actor/action/target/date filters and 50-row paging. |
| Justified order access | UI present | Reason-gated order lookup, audited by the server. |
| Message support access | UI present (placeholder) | The guarded API returns `501` because message records do not exist. |
| Support cases | Missing | No case model or workflow exists. |
| Security events | API only | Audit events exist; there is no dedicated security-event view. |
| Analytics | Missing | No platform analytics controls exist. |
| Platform settings | Missing | `settings.manage` is grantable; the page has a placeholder and no settings API exists. |
| Integration health and recovery operations | Missing | No admin workflows exist. |

## Permission matrix and routes

The shared guard requires an authenticated actor, platform role `ADMIN`, and the exact non-revoked permission row. Role-only admins and normal users receive `403` from all ten admin APIs. `/admin` checks the same guard for each permission and uses Next.js `forbidden()` when no permission is active.

| Route | Required permission | Behavior |
| --- | --- | --- |
| `GET /api/admin/users` | `users.manage` | Search by name or email; records search audit. |
| `PATCH /api/admin/users/[id]/status` | `users.manage` | Suspend or restore with a required reason. |
| `GET /api/admin/applications` | `applications.review` | Lists pending account requests. |
| `POST /api/admin/applications/[id]/decision` | `applications.review` | Approves or rejects with an audited decision and notification. |
| `POST /api/admin/cafes/[id]/verify` | `cafes.verify` | Verify, reject, suspend, or restore with a required reason. |
| `GET /api/admin/moderation/reports` | `moderation.review` | Lists open reports and records queue access. |
| `POST /api/admin/moderation/reports/[id]/decision` | `moderation.review` | Records dismiss, hide, or remove with a required reason. |
| `GET /api/admin/audit` | `audit.view` | Filters audit records and returns a bounded page. |
| `POST /api/admin/orders/[id]/view` | `orders.view_justified` | Requires a reason of 10–1000 characters and audits success or rejection. |
| `POST /api/admin/messages/[id]/view` | `messages.view_justified` | Requires and audits a reason; returns `501` because message records do not exist. |

The permission codes are `users.manage`, `applications.review`, `cafes.verify`, `moderation.review`, `audit.view`, `settings.manage`, `orders.view_justified`, and `messages.view_justified`.

## Grant command

Run `npm run db:grant-admin -- your@email --repair` to repair an existing account. Without `--repair`, an existing account is reported and left unchanged. To create a new development account, run `npm run db:grant-admin -- your@email --create`; the command prompts for a display name and reads the new password at a hidden prompt. It applies the registration password policy, stores an Argon2id hash, marks the new account verified, and grants all eight platform permissions. It never grants café membership. Production grants require 2FA on the target account.

Successful output contains only `email`, `userId`, `platformRole`, `approvalStatus`, and `activePermissions` count.

The owner-provided existing account was repaired in `cafehub_dev` as `ADMIN`, `APPROVED`, with eight active permission rows. Café memberships were not changed. The current gate and approval-flow evidence is in `VERIFICATION_CONTROL_PANEL.md`.

## Tests

The current `src/lib/platform-admin.integration.test.ts` contains 20 tests. Key cases include:

- `rejects normal users and role-only admins on every admin API route`
- `requires applications.review and approves or rejects applications with audited decisions`
- `creates all eight grants once and records one system grant audit row`
- `reports existing partial grants unchanged without repair, then repairs role and permissions idempotently`
- `suspending blocks login and revokes sessions; restoring permits a new login`

The current full gate and test totals are recorded in `VERIFICATION_CONTROL_PANEL.md`.

## Historical migration and gate

The earlier platform-admin work added `20261226194000_platform_admin_access`. This repair added no schema change and edited no migration. The integration runner reset only `cafehub_test` and applied all six migrations from scratch.

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASS, exit 0. |
| `npm run lint` | PASS, exit 0; this package script runs `tsc --noEmit`. |
| `npm run build` | PASS; Prisma Client generated and Next.js built all routes. |
| `npm run test` | PASS, 4 files and 28 tests. |
| `npm run test:integration` | PASS on `cafehub_test`, 8 files and 153 tests; 0 skipped. |
| `prisma migrate status` | PASS on `cafehub_dev`; 6 migrations found and schema up to date. |

## Files changed

- `prisma/schema.prisma` — permission, audit, moderation, and suspension models and fields.
- `prisma/migrations/20261226194000_platform_admin_access/migration.sql` — additive platform-admin migration.
- `src/lib/platform-admin/permissions.ts` — stable permission-name mapping.
- `src/lib/platform-admin/repository.ts` — permission grants, audit records, and admin data access.
- `src/lib/platform-admin/service.ts` — admin rules, password policy, and sensitive-view reasons.
- `src/lib/platform-admin/http.ts` — consistent authorization and input-error responses.
- `src/lib/access.ts` — shared exact-permission guard.
- `src/lib/identity/service.ts` — block suspended accounts at login.
- `src/lib/catalog.ts` and `src/lib/orders.ts` — exclude suspended cafés from discovery and new checkout.
- `src/app/api/admin/cafes/[id]/verify/route.ts` — guarded café decisions.
- `src/app/api/admin/users/route.ts` and `src/app/api/admin/users/[id]/status/route.ts` — guarded user search and status changes.
- `src/app/api/admin/moderation/reports/route.ts` and `src/app/api/admin/moderation/reports/[id]/decision/route.ts` — guarded report queue and decisions.
- `src/app/api/admin/audit/route.ts` — guarded audit filters and pagination.
- `src/app/api/admin/orders/[id]/view/route.ts` and `src/app/api/admin/messages/[id]/view/route.ts` — reason-gated audited support placeholders.
- `src/app/admin/page.tsx` and `src/app/admin/verify.tsx` — permission-scoped tools and page-level 403 handling.
- `src/app/layout.tsx` and `src/app/styles.css` — permission-aware navigation and admin result styling.
- `next.config.ts` — enable Next.js auth interrupts for the page-level 403 response.
- `scripts/grant-platform-admin.ts` and `scripts/grant-admin-dev.mjs` — hidden-password grant command and Windows launcher.
- `scripts/console-prompts.ts` and `package.json` — shared hidden prompt and `db:grant-admin` script.
- `src/lib/platform-admin.integration.test.ts` — route, permissions, grant, suspension, audit, and sensitive-access coverage.
- `src/lib/stage-a.integration.test.ts` — grant the Stage A admin fixture the required flag and reason; assertions unchanged.
- `docs/DECISIONS/ADR-0009-platform-admin.md` — record permission and access decisions.
- `docs/PROGRESS.md` and `CAFEHUB-STATUS.md` — record shipped admin scope and remaining gaps.
- `docs/VERIFICATION_ADMIN.md` — this gate report.

