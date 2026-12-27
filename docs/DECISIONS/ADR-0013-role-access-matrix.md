# ADR-0013: Role access matrix decisions

Status: Accepted by the owner for the seven decisions recorded in `docs/ACCESS_MATRIX.md`.

## Decisions

1. **Manager scope.** MANAGER may read pickup orders and update pickup status for assigned cafés. MANAGER cannot change café profile, menu, pickup settings, opening hours, or staff. The existing staff list read remains available to MANAGER for its exact café. Café mutation is OWNER-only.
2. **Customer entitlement.** Cart reads/writes, quotes, checkout, own-order listing, and own-order cancellation require an approved account and an existing `AccountApplication` with `requestedRole=CUSTOMER` and `status=APPROVED`. A missing application is denied with 403.
3. **Platform settings unavailable.** No settings API or settings page/panel is exposed. `settings.manage` is excluded from grantable permissions. The Prisma enum value and permission-code mapping remain for existing rows; this decision does not revoke database rows.
4. **Messages unavailable.** Message access keeps its exact `messages.view_justified` permission check and audit placeholder. Authorized valid requests return 501 with an empty body; no message data is read.
5. **Exact admin permissions.** Every platform admin API keeps its exact `requirePlatformPermission` check. `platformRole=ADMIN` by itself grants no API action. No broad role-only admin bypass is added.
6. **Promotions unavailable.** No promotion route or page is added or exposed until a later workflow is specified.
7. **Waiter denied.** WAITER has no current order-read, pickup, settlement, handoff, or dine-in/QR actions. No dine-in workflow is added.

## Enforcement and verification

Central café role rules live in `src/lib/access.ts`; exact route checks remain in the API handlers. Customer entitlement is checked by `requireRequestedRole`. Route-handler integration tests cover manager and waiter boundaries, customer application presence, settings grant exclusion, and message 501 empty-body behavior. No database schema change or migration is required.
