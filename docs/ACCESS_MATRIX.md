# CaféHub access matrix

Read-only snapshot of route/page guards and the stated six-role policy. A café role is checked against the exact café; platform ADMIN grants no café membership. `src/lib/access.ts` is abbreviated below as `access.ts` only in cells.

## API inventory

- `GET /api/account/approval-status` — signed-in own account; read approval state (`route.ts:8-11`).
- `POST /api/account/delete/request` — approved own account; issue deletion request (`route.ts:9-15`). `POST /api/account/delete/confirm` — single-use token; delete account and clear session (`route.ts:14-15`).
- `GET /api/account/export` — approved own data export (`route.ts:7-10`). `GET,POST /api/account/google/link` — approved own linkage status/start link (`route.ts:10,15-20`).
- `GET,PATCH /api/account/preferences` — approved own preferences read/write (`route.ts:9-11,20-24`). `GET,PATCH /api/account/profile` — approved own profile read/name update (`route.ts:11-15,25-29`).
- `GET /api/account/two-factor/status`; `POST /api/account/two-factor/setup`, `/confirm`, `/disable` — approved own 2FA read/configuration (`status:6`, `setup:7`, `confirm:9`, `disable:9`).
- `GET /api/admin/applications`; `POST /api/admin/applications/[id]/decision` — `applications.review`; list/decide applications (`applications:8`, `decision:11`).
- `GET /api/admin/audit` — `audit.view`; read audit log (`route.ts:14`). `POST /api/admin/cafes/[id]/verify` — `cafes.verify`; verify/reject café (`route.ts:10,22`).
- `POST /api/admin/messages/[id]/view` — `messages.view_justified`; records a placeholder/access attempt (`route.ts:11,18`). `GET /api/admin/moderation/reports`; `POST /api/admin/moderation/reports/[id]/decision` — `moderation.review`; list/decide (`reports:8`, `decision:11,18`).
- `POST /api/admin/orders/[id]/view` — `orders.view_justified`; audited order view (`route.ts:11,18`). `GET /api/admin/users`; `PATCH /api/admin/users/[id]/status` — `users.manage`; search/suspend/restore (`users:8`, `status:11,18`).
- `GET /api/auth/google/start`, `/status`, `/callback` — public OAuth setup/status; callback validates OAuth state and processes sign-in (`start:5`, `status:3`, `callback:7,19`). `POST /api/auth/google/signup` — pending signup token plus CUSTOMER/CAFE_OWNER choice (`route.ts:10,16`).
- `POST /api/auth/login`, `/register` — public credentials/registration (`login:10,17`, `register:15,21`). `POST /api/auth/logout` — revokes the presented current session (`route.ts:3`).
- `POST /api/auth/password-reset/request`, `/confirm` — public request / single-use reset token (`request:10,22`, `confirm:8,14`). `POST /api/auth/password/change` — signed-in own account (`route.ts:9-18`).
- `POST /api/auth/two-factor/verify` — pending login challenge (`route.ts:8,15`). `POST /api/auth/verify-email/request` — public generic request (`route.ts:9,14`); `POST /api/auth/verify-email` — single-use token (`route.ts:8,13`).
- `POST /api/cafes/[id]/manage` — exact-café `cafe.manage` (OWNER only); change café profile, menu, pickup settings/hours (`route.ts:9,15,52-98`).
- `GET /api/catalog`; `GET /api/catalog/[slug]/menu` — public café discovery/menu reads (`route.ts:4-5` in each file).
- `GET,POST /api/orders` — requested CUSTOMER; read cart, quote, save cart, checkout (`route.ts:15,27,32-35`). `GET /api/orders/mine` — requested CUSTOMER; read own orders (`route.ts:4`).
- `GET /api/orders/[id]` — approved own customer order or exact-café order-read membership; read order (`route.ts:17,27`). `PATCH` — own pending cancellation, exact-café prepare/settle/handoff, or reasoned rejection by OWNER (plus the explicit platform override) (`route.ts:37,48-70`).
- `GET /api/staff/orders` — exact memberships with `cafe.orders.read`; read their cafés' active pickup queue (`route.ts:7-12`).
- `GET /api/receipts/[orderId]` — approved customer may read own receipt; exact-café OWNER/MANAGER may read café receipts; KITCHEN/WAITER denied (`route.ts:7-16`; `receipts.ts:15-35`).
- Café receipt list — OWNER/MANAGER can read assigned café receipts; implemented by `GET /api/cafes/[id]/receipts` (`route.ts:6-11`).
- `POST /api/owner/cafes` — approved user plus approved CAFE_OWNER application; create private café and OWNER membership (`route.ts:10,13`; `owner-cafe-service.ts:14-17`).
- `GET /api/owner/cafes/[cafeId]/staff` — exact-café OWNER/MANAGER; list staff (`route.ts:22-23`). `POST` same path — exact-café OWNER; add staff (`route.ts:31,36`).
- `PATCH,DELETE /api/owner/cafes/[cafeId]/staff/[membershipId]` — exact-café OWNER; change/remove staff (`route.ts:22,35-36`).
- `POST,DELETE /api/profile/avatar` — approved own account; upload/replace/remove avatar (`route.ts:23-26,42-45`). `GET /api/users/[id]/avatar` — approved user, self ID only; read own avatar (`route.ts:9-14`).

## Page inventory

- `GET /account` — signed-in own account; renders approval state and own security controls (`page.tsx:12-19`). `GET /profile` — approved signed-in own profile (`page.tsx:6-9`).
- `GET /admin` — approved user with at least one active platform permission; café list only with `cafes.verify` (`page.tsx:12-23`). `GET /owner` — approved OWNER only (`owner/page.tsx:17,25-26`); owner completed orders link to individual receipts. `GET /receipts` — assigned café receipts for OWNER/MANAGER (`receipts/page.tsx:15-26`). `GET /receipts/[orderId]` — receipt viewer; API enforces receipt access (`receipts/[orderId]/page.tsx:4-7`).
- `GET /kitchen` — approved user with `cafe.orders.read` membership in some café (`page.tsx:10-18`). `GET /orders` — approved account; redirects non-CUSTOMER application holders (`page.tsx:7`).
- `GET /approval-status` — signed-in own approval (`page.tsx:11-14`). `GET /`, `GET /cafes/[slug]` — public discovery and café detail (`page.tsx:13`, `page.tsx:13`).
- `GET /delete-account` re-exports `/delete-account/confirm`; `GET /delete-account/confirm` — token presence only; renders confirmation form, does not consume token (`page.tsx:1`, `confirm/page.tsx:7-13`).
- `GET /login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` — public auth forms; reset/verification pages carry token input (`login/page.tsx:10`, `register/page.tsx:10`, `forgot-password/page.tsx:6`, `reset-password/page.tsx:3`, `verify-email/page.tsx:3`).

## Role matrix

Cells cite the central authorization rule or the route/service that enforces the action. `missing` means the role-specific guard/route is absent or conditional.

| Action | PLATFORM_ADMIN | CAFE_OWNER | MANAGER | KITCHEN | WAITER | CUSTOMER |
|---|---|---|---|---|---|---|
| Public café/menu discovery | allowed (catalog route.ts:4-5) | allowed (catalog route.ts:4-5) | allowed (catalog route.ts:4-5) | allowed (catalog route.ts:4-5) | allowed (catalog route.ts:4-5) | allowed (catalog route.ts:4-5) |
| Own profile/security/export | own-only (access.ts:29-34) | own-only (access.ts:29-34) | own-only (access.ts:29-34) | own-only (access.ts:29-34) | own-only (access.ts:29-34) | own-only (access.ts:29-34) |
| Café profile/menu/pickup settings | denied (access.ts:52-58) | allowed (access.ts:18) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) |
| Café staff list | denied (access.ts:52-58) | allowed (access.ts:19) | allowed (staff route.ts:22; access.ts:19) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) |
| Café staff add/change/remove | denied (access.ts:52-58) | allowed (access.ts:20) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) |
| Pickup queue / order read | denied (access.ts:52-58) | allowed (access.ts:21; orders/[id]/route.ts:27) | allowed (access.ts:21; orders/[id]/route.ts:27) | allowed (access.ts:21; orders/[id]/route.ts:27) | denied (access.ts:52-58) | own-only (orders/[id]/route.ts:22-27) |
| Accept/prepare pickup order (`PENDING→ACCEPTED→PREPARING→READY`) | denied (access.ts:52-58) | allowed (access.ts:24; orders/[id]/route.ts:67-70) | denied (access.ts:24; orders/[id]/route.ts:68-70) | allowed (access.ts:24; orders/[id]/route.ts:67-70) | denied (access.ts:52-58) | denied (access.ts:52-58) |
| Reject accepted order with reason | allowed with `orders.override` (orders/[id]/route.ts:50-54) | allowed (access.ts:27; orders/[id]/route.ts:50-55) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (orders/[id]/route.ts:57-60) |
| Mark pickup payment paid / settle | denied (access.ts:52-58) | allowed (access.ts:25; orders/[id]/route.ts:63-65) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (orders/[id]/route.ts:63-65) |
| Complete pickup handoff | denied (access.ts:52-58) | allowed (access.ts:26; orders/[id]/route.ts:67-70) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (access.ts:52-58) | denied (orders/[id]/route.ts:67-70) |
| Café receipt list | denied (no platform list route) | allowed (GET cafes/[id]/receipts/route.ts:6-11) | implemented: allowed (GET cafes/[id]/receipts/route.ts:6-11) | denied (access.ts:30) | denied (access.ts:30) | denied (access.ts:15-16) |
| Individual receipt | permission-gated, reason required (receipts.ts:16-28) | allowed (access.ts:28; receipts.ts:30-35) | allowed (access.ts:28; receipts.ts:30-35) | denied (receipts.ts:30-32) | denied (receipts.ts:30-32) | own-only (receipts.ts:15-16) |
| Cart, checkout, own-order cancel | denied (access.ts:39-45) | denied (access.ts:39-45) | denied (access.ts:39-45) | denied (access.ts:39-45) | denied (access.ts:39-45) | own-only (orders/route.ts:15,27; access.ts:39-45) |
| Platform actions (exact permission required) | allowed if exact permission (access.ts:63-68) | denied (access.ts:65-66) | denied (access.ts:65-66) | denied (access.ts:65-66) | denied (access.ts:65-66) | denied (access.ts:65-66) |
| Platform settings management | missing (unavailable; permissions.ts:15) | missing (unavailable; permissions.ts:15) | missing (unavailable; permissions.ts:15) | missing (unavailable; permissions.ts:15) | missing (unavailable; permissions.ts:15) | missing (unavailable; permissions.ts:15) |
| Café promotions | missing (unavailable; no route) | missing (unavailable; no route) | missing (unavailable; no route) | missing (unavailable; no route) | missing (unavailable; no route) | missing (unavailable; no route) |
| Waiter dine-in/table/QR actions | missing (no route) | missing (no route) | missing (no route) | missing (no route) | missing (no route) | missing (no route) |

## Owner review — decided

1. **DECIDED — Manager scope (2026-12-28):** MANAGER can read staff, pickup orders, and assigned café receipts. MANAGER cannot reject, settle, change order status, or change café/menu/staff data (`src/lib/access.ts:19,21,24,28`; `src/app/api/cafes/[id]/receipts/route.ts:6-11`). The café receipt-list route is implemented.
2. **DECIDED — CUSTOMER entitlement:** approved CUSTOMER application required; missing/mismatched applications return 403 (`src/lib/access.ts:39-45`). Tests: `identity.integration.test.ts:100`; `orders-stage-b.integration.test.ts:70`.
3. **DECIDED — Platform settings unavailable:** no settings route/panel; excluded from grants while enum/mapping remain (`permissions.ts:3-15`; `admin/verify.tsx:160-169`). Tests: `platform-admin.integration.test.ts:77`; `verify.unit.test.tsx:33`.
4. **DECIDED — Messages unavailable:** exact permission remains required; audited placeholder returns 501 with empty body (`src/app/api/admin/messages/[id]/view/route.ts:9-19`). Test: `platform-admin.integration.test.ts:342`.
5. **DECIDED — Admin permission scope:** each admin API requires its exact permission; ADMIN role alone is insufficient (`src/lib/access.ts:63-68`). Test: `platform-admin.integration.test.ts:84`.
6. **DECIDED — Promotions unavailable:** no promotion route/page is present or added. Test: `platform-admin.integration.test.ts:77-81`.
7. **DECIDED — WAITER denied:** no waiter order, pickup, settlement, or dine-in actions; café map excludes WAITER (`src/lib/access.ts:18-24`). Test: `identity.integration.test.ts:336-365`.

## Missing guards / routes

- No settings endpoint/panel, promotions route/page, or waiter dine-in/QR routes exist. Public catalog and token-possession auth endpoints intentionally have no platform/café role guard.
