# ADR-0008: Order integrity and pickup eligibility

- Status: Accepted
- Date: 2026-12-26

## Context

Stage B exposed gaps in checkout retries, price review, currency snapshots, cart persistence, payment settlement, pickup schedules, and stale staff actions. Order creation must remain authoritative on the server and preserve historical order data.

## Decisions

1. `MenuItem.currency` is the price source. The server rejects a cart with more than one currency or an invalid currency code. Quotes, orders, order lines, and payment records carry currency with each amount. Unit, line, and order totals must fit PostgreSQL `Int` minor units.
2. The server builds a quote hash from current item names, modifiers, unit prices, line totals, and currency. Checkout recalculates inside its transaction and compares the quote hash. Client totals and prices do not determine the charged amount. A changed hash returns the new quote for customer review.
3. Each customer has one server stored cart. A cart edit increments its revision. Checkout claims that revision and writes an order in the same transaction. The database enforces one order per cart revision and one order per customer idempotency key. A repeated matching request returns the existing order; key reuse with different content returns a conflict.
4. Pay at pickup creates one `Payment` row with the order. Only an OWNER may mark pickup payment paid through settlement; settlement records status, actor, and time. Retrying settlement returns the same row. This records no online payment authorization or charge.
5. Staff transitions require the current status observed by the caller. The service checks that status and the existing transition table inside the transaction before writing.
6. Cafés must enable pickup and have a weekly schedule before checkout. The schedule uses an IANA timezone and local minute intervals with an inclusive opening and exclusive closing boundary. Missing or invalid schedule data means pickup is closed. UTC closure intervals can temporarily block otherwise open hours.

## Order lifecycle addendum — 2026-12-28

- Cash-at-counter orders start `ACCEPTED` and stay `UNPAID` until an OWNER marks the payment paid through settlement. Handoff completion requires settlement.
- An OWNER may reject an `ACCEPTED` order. Rejection uses `OUT_OF_ITEM`, `CAFE_CLOSED`, or `OTHER`; `OUT_OF_ITEM` requires at least one order item ID, and `OTHER` requires a note of at least 10 characters. Rejected orders are terminal and never receive a receipt. A platform admin with the existing explicit override permission remains governed by the platform-admin policy.
- When a paid pickup order reaches `COMPLETED`, create one receipt in the same transaction from stored order totals and item snapshots. Do not recalculate prices. Receipt creation is idempotent and later menu edits do not change the receipt.
- The customer may view their own receipt. OWNER and MANAGER may view receipts for assigned cafés. KITCHEN and WAITER cannot view receipts. OWNER and MANAGER receipt-list access is the policy; the café receipt-list route remains unimplemented.

## Migration and compatibility

The new migration adds cart, schedule, closure, and payment tables; stores cart revision, request fingerprint, and line currency; and adds café pickup settings. It backfills one payment record for every existing order, using the latest recorded settlement event when one exists. Existing order and line snapshots remain unchanged. No existing migration is edited.

Existing cafés start with pickup disabled and no hours, so they cannot accept checkout until an owner or manager configures pickup. Development fixtures configure both cafés for local testing.

## Consequences

The web and mobile clients save cart changes through the same API. Both must review a server quote before checkout. A retry is safe across clients because cart revision uniqueness is enforced in PostgreSQL. Owners and managers can configure timezone, weekly hours, pickup pause, and closures. Online payments remain out of scope.
