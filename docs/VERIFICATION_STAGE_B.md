# Stage B verification

## Scope and baseline

Stage B covered ISS-009, ISS-010, ISS-011, ISS-012, ISS-013, ISS-014, ISS-015, ISS-020, and ISS-043, using the descriptions and file references in `docs/ISSUES.md`.

Before implementation, `npm run test:integration` ran the new route-handler reproductions against `cafehub_test`. Result: 1 test file failed, 5 passed; 11 tests failed, 80 passed of 91. Reproduced failures included mismatched idempotency-key reuse returning 201, same-total line-price changes being accepted, mixed currency being accepted, forged client totals being treated as price conflicts, integer overflow reaching PostgreSQL, absent persistent-cart routes, checkout outside unconfigured hours being accepted, stale transitions being applied, settlement retries returning 409, and the missing payment record.

## Issue results

| Issue | Status | Failing then passing evidence |
| --- | --- | --- |
| ISS-009 | VERIFIED | `rejects reuse of an idempotency key for different cart contents`: pre-fix retry returned 201 for changed contents; post-fix returns 409 and keeps one order. |
| ISS-010 | VERIFIED | `creates one order and one payment for duplicate checkout with the same Idempotency-Key` and `creates one order for parallel requests without an idempotency key`: the old route rejected no-key requests and did not store a payment; cart revision uniqueness now returns one order/payment for retries. |
| ISS-011 | VERIFIED | `uses server prices when the client sends a forged total` and `detects changed line prices even when the cart total stays the same`: pre-fix returned 409 for a forged total and accepted changed line prices with the same aggregate; post-fix uses the saved server quote and returns `PRICE_CHANGED` for a changed quote hash. |
| ISS-012 | VERIFIED | `refuses checkout totals outside the PostgreSQL integer range`: pre-fix reached an INT4 conversion error; post-fix returns `PRICE_OVERFLOW` before writing. Owner price and modifier inputs are bounded too. |
| ISS-013 | VERIFIED | `refuses a mixed-currency cart`: pre-fix quote returned 200; post-fix returns `MIXED_CURRENCY`. Currency is snapshotted on quote, order, line, and payment. |
| ISS-014 | VERIFIED | `checks pickup at the opening boundary in the café timezone` and `refuses checkout during an active café closure`: pre-fix accepted checkout with no schedule; post-fix blocks before opening and during closure, then accepts at the café-local opening boundary. |
| ISS-015 | VERIFIED | `persists a server cart and returns recalculated items and totals after a refresh`: pre-fix cart action returned 400; post-fix GET reload returns the server cart with a freshly calculated quote. Web and mobile clients save cart edits through this API. |
| ISS-020 | VERIFIED | `returns the original settlement on retry`: pre-fix second settlement returned 409; post-fix returns the same unique payment record and preserves one payment row. |
| ISS-043 | VERIFIED | `rejects a stale expected state through the transition API` plus the generated invalid-transition matrix: pre-fix ignored `expectedStatus`; post-fix returns 409 and leaves status unchanged for every invalid API transition pair. |

## Migration

Added `prisma/migrations/20261226175023_stage_b_order_integrity/migration.sql`. No existing migration changed. It adds server carts, café timezone/pickup settings, weekly hours, closures, line currency, order fingerprints/cart revision constraints, and one payment record per order. Existing orders receive payment records during migration; existing line currency is copied from its order.

`npm run db:migrate` applied the migration to `cafehub_dev`. `prisma migrate status` reports up to date. The read-only schema drift check `prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` reported no difference. Integration runs reset only `cafehub_test`.

## Files changed

- `.gitignore` — ignore the complete local `outputs/` directory.
- `docs/PROGRESS.md` — record Phase 2B complete with owner manual confirmation; keep Phase 3 TODO.
- `docs/ISSUES.md` — verify only the nine Stage B issues and record ISS-062 as the reported preferences 429 observation.
- `docs/DECISIONS/ADR-0008-order-integrity.md` — record quote, cart, payment, transition, currency, and pickup-hours decisions.
- `docs/VERIFICATION_STAGE_B.md` — record this gate evidence.
- `prisma/schema.prisma` — add cart, schedule, closure, payment, and snapshot fields.
- `prisma/migrations/20261226175023_stage_b_order_integrity/migration.sql` — add the append-only Stage B schema and historical payment backfill.
- `prisma/fixtures.ts` — seed explicit café timezone and pickup schedules.
- `src/lib/orders.ts` — recalculate quotes, enforce idempotency, persist carts, check pickup eligibility, bound totals, and make settlements retry-safe.
- `src/app/api/orders/route.ts` — expose server cart read, save, quote, and checkout operations.
- `src/app/api/orders/[id]/route.ts` — require the caller's expected state for transitions.
- `src/app/api/cafes/[id]/manage/route.ts` — validate and save currency, price limits, pickup settings, hours, and closures.
- `src/lib/catalog.ts` — include item currency in public menu data.
- `src/app/cafes/[slug]/menu.tsx` — persist web cart edits and review server quote before checkout.
- `src/app/owner/page.tsx` — load pickup schedule and closure data for management.
- `src/app/owner/manage.tsx` — add café pickup schedule, pause, and closure controls; expose item currency.
- `mobile/App.js` — restore and save server cart, submit revision-based checkout, and display item currency.
- `src/lib/orders-stage-b.integration.test.ts` — add API route coverage for all Stage B invariants.
- `src/lib/orders.test.ts` — keep existing service tests aligned with quote hashes, schedules, and expected states.
- `src/lib/identity.integration.test.ts` — supply the expected state in the existing manager transition test; assertions remain unchanged.

## Gate results

Commands ran in the requested order.

| Step | Command | Result |
| --- | --- | --- |
| 1 | `npm run typecheck` | Passed. |
| 2 | `npm run lint` | Passed; script runs `tsc --noEmit`. |
| 3 | `npm run build` | Passed; optimized Next.js build completed. |
| 4 | `npm run test` | 4 files passed; 28 tests passed. |
| 5 | `npm run test:integration` | First gate attempt: 120 passed and one Stage A auth test timed out. Full guarded rerun: 6 files passed; 121 tests passed; 0 skipped. Database was `cafehub_test`. |
| 6 | `prisma migrate status` | `cafehub_dev` reported up to date. Drift check reported no difference. |

No Prisma client EPERM lock occurred. No Stage B test was skipped. The transient Stage A timeout did not recur on the full integration rerun.
