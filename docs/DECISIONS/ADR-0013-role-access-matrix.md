# ADR-0013: Role access matrix decisions

Status: Accepted by the owner for the decisions recorded in `docs/ACCESS_MATRIX.md`.

## Decisions

1. **Manager scope.** MANAGER may read pickup orders and staff and view receipts for assigned cafés. MANAGER cannot reject orders, settle payment, change order status, or change café profile, menu, pickup settings, opening hours, or staff. Café mutation is OWNER-only.
2. **Customer entitlement.** Cart reads/writes, quotes, checkout, own-order listing, and own-order cancellation require an approved account and an existing `AccountApplication` with `requestedRole=CUSTOMER` and `status=APPROVED`. A missing application is denied with 403.
3. **Platform settings unavailable.** No settings API or settings page/panel is exposed. `settings.manage` is excluded from grantable permissions. The Prisma enum value and permission-code mapping remain for existing rows; this decision does not revoke database rows.
4. **Messages unavailable.** Message access keeps its exact `messages.view_justified` permission check and audit placeholder. Authorized valid requests return 501 with an empty body; no message data is read.
5. **Exact admin permissions.** Every platform admin API keeps its exact `requirePlatformPermission` check. `platformRole=ADMIN` by itself grants no API action. No broad role-only admin bypass is added.
6. **Promotions unavailable.** No promotion route or page is added or exposed until a later workflow is specified.
7. **Waiter denied.** WAITER has no current order-read, pickup, settlement, handoff, or dine-in/QR actions. No dine-in workflow is added.
8. **Kitchen scope.** KITCHEN may accept a pending order, advance an accepted order to `PREPARING`, and a preparing order to `READY`. KITCHEN cannot reject, settle payment, or view receipt lists or individual receipts.
9. **Owner order and receipt scope.** OWNER may reject an accepted order through the reasoned rejection action, mark pickup payment paid through settlement, and view the café's receipt list and individual receipts.
10. **New decision — 2026-12-28, manager receipt visibility.** MANAGER may view the receipt list and individual receipts for assigned cafés. This grants read access only; it does not grant rejection, settlement, order status changes, café, menu, or staff changes.
11. **Cash pickup state.** Cash-at-counter pickup orders start `ACCEPTED` and remain unpaid until an OWNER records settlement.

## Enforcement and verification

Central café role rules live in `src/lib/access.ts`; exact route checks remain in the API handlers. Customer entitlement is checked by `requireRequestedRole`. Route-handler integration tests cover manager, kitchen, waiter, receipt, customer application, settings, and message boundaries. The café receipt-list API and `/receipts` page enforce membership-scoped access; no database schema change or migration is required for these access decisions.
