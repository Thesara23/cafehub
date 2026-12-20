# CaféHub

Multi-café discovery, digital menus, pickup ordering, and staff fulfillment. Next.js, Expo, PostgreSQL, and Prisma.

See the [feature inventory](CAFEHUB-STATUS.md), [mobile setup](mobile/README.md), [mobile release roadmap](docs/CafeHub-Mobile-Roadmap.md), and [build master prompt](docs/CafeHub-Mobile-Build-Master-Prompt.md).

## Local setup

1. Install Node.js 20+ and PostgreSQL 15+.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, a random `SESSION_SECRET` of at least 32 characters, and a unique `CAFEHUB_SEED_PASSWORD` of at least 12 characters.
3. Create an empty development database named in `DATABASE_URL`. If your database already has tables or records, stop and back it up before applying the baseline migration.
4. Run `npm ci`, `npm run db:migrate`, `npm run db:seed`, then `npm run dev`.
5. Open `http://localhost:3000`.

The seed creates development accounts only. It reads `CAFEHUB_SEED_PASSWORD` from `.env`, hashes it, and does not replace existing account passwords on repeat runs. Never use development accounts or secrets in production.

| Primary demo login | Access |
| --- | --- |
| Signed out | Guest discovery and public menus |
| `owner@cafehub.test` | Roshan House owner |
| `admin@cafehub.test` | Platform café verification |
| `customer@cafehub.test` | Signed-in customer and personal orders |

Additional seeded fixtures cover Blue Door Coffee ownership, kitchen access, and cross-customer isolation checks.

## What works

- Published café discovery by city/name and known atmosphere/accessibility attributes; unknown amenity values remain visible.
- Café pages, directions, live menus, customer registration/login, pickup quote and checkout, customer order polling and pending-only cancellation.
- Owner profile, amenity, category, item, price, availability, and modifier-group editing.
- Café-scoped owner/kitchen queue, fulfillment transitions, payment-at-pickup settlement, and settlement-gated completion.
- Separately granted platform admin café verification, with audit events for verification and revocation.
- Order snapshots, a unique per-customer idempotency key, expected-state status updates, and actor/time order events.

## Mobile install targets

The mobile app is an Expo source project. No signed phone install package has been produced yet. The release plan targets an Android APK for internal installation, an Android AAB for Google Play, and an iOS TestFlight beta. Phones do not install Windows `.exe` files. A Windows desktop `.exe` would be a separate product target.

## Known gaps and decisions

- The mobile project still needs a committed lockfile, release build profiles, signed builds, and physical-device verification.
- GitHub Actions checks, branch rules, and release artifacts are not configured yet.

- No UML or existing migration history was supplied in the starter workspace. A baseline migration is generated from the Prisma schema in `prisma/migrations/`; it has not been applied to a database in this environment.
- Pilot currency is IRR, stored as integer minor units. Confirm the market's intended currency unit before production; current demo prices are expressed as IRR amounts.
- Demo cafés use Tehran as sample location data. Confirm launch market and currency formatting before production.
- Owners and kitchen staff can reject pending orders. Customers can cancel only pending orders. Cancellation after acceptance stays disabled until the owner defines the operational rule.
- Modifier option price deltas and availability are editable in the owner menu editor.
- No object storage is configured because uploaded media are outside the first release.
- No external payment provider, delivery fulfillment/pricing, dine-in tables, reviews, social feed, café support tools beyond verification, or notifications are included.
- Database-backed race and cross-café access checks require a configured PostgreSQL database and are not claimed as passed until run against it.

## Release checks to run

`npm test` and `npm run lint` check application code. For full workflow and isolation checks, configure PostgreSQL, migrate and seed, then use the seeded accounts above to place an order, change its status from the correct café's staff login, and confirm the second customer cannot open it. Concurrent checkout/update behavior relies on the database unique constraint, serializable transactions, and conditional status updates; it still needs execution against the deployment PostgreSQL version before launch.

## Backlog

Dine-in table sessions, waiter orders, billing and QR ordering; online payments after market/provider selection; delivery rules; favorites, reviews, ratings, maps and recommendations; promotions, events, reservations, analytics; social feed and moderation/privacy controls; push/email notifications; optional loyalty, split bills, and advanced personalization.
