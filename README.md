# CaféHub

Multi-café discovery, digital menus, pickup ordering, and staff fulfillment. Next.js, Expo, PostgreSQL, and Prisma.

See the [feature inventory](CAFEHUB-STATUS.md), [mobile setup](mobile/README.md), [mobile release roadmap](docs/CafeHub-Mobile-Roadmap.md), and [build master prompt](docs/CafeHub-Mobile-Build-Master-Prompt.md).

## Local setup

1. Install Node.js 20+ and PostgreSQL 15+.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `TEST_DATABASE_URL`, `CAFEHUB_BASE_URL`, and a unique `CAFEHUB_SEED_PASSWORD` of at least 12 characters. Keep credentials only in the ignored `.env` file.
3. Create an empty local development database named `cafehub_dev` (or `cafehub_dev_<suffix>`) and use that name in `DATABASE_URL`. If your database already has tables or records, stop and back it up before applying the baseline migration.
4. Run `npm ci`, `npm run db:migrate`, `npm run db:seed`, then `npm run dev`.
5. Open `http://localhost:3000`.
6. Set `CAFEHUB_IDENTITY_ENCRYPTION_KEY` to a private base64 encoding of 32 random bytes before enabling two-factor authentication. Keep the key stable across restarts and deployments.
7. Google web sign-in is optional. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` privately to enable it. Without valid values, the sign-in button stays disabled.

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
- Café pages, directions, live menus, registration/login/logout, email verification, password reset/change, pickup quote and checkout, customer order polling and pending-only cancellation.
- Owner profile, amenity, category, item, price, availability, and modifier-group editing.
- Café-scoped owner/kitchen queue, fulfillment transitions, payment-at-pickup settlement, and settlement-gated completion.
- Platform `ADMIN` café verification, with audit events for verification and revocation. Café access is separately assigned through exact-café `OWNER`, `MANAGER`, `KITCHEN`, and `WAITER` memberships.
- Phase 2B identity extras: web Google OAuth with explicit account linking, TOTP with one-use recovery codes, mobile and web second-step login, account deletion confirmation, own-data export, and email/marketing preferences.
- Argon2id password hashes, SHA-256-hashed opaque server-side sessions and one-use reset/verification tokens; password changes revoke other sessions.
- Order snapshots, a unique per-customer idempotency key, expected-state status updates, and actor/time order events.

## Mobile install targets

The mobile app is an Expo source project. No signed phone install package has been produced yet. The release plan targets an Android APK for internal installation, an Android AAB for Google Play, and an iOS TestFlight beta. Phones do not install Windows `.exe` files. A Windows desktop `.exe` would be a separate product target.

## Known gaps and decisions

- Identity email delivery is development-only and redacts link tokens in console output. A production `EmailSender` provider must be selected and implemented before a production server will start. Existing bcrypt password hashes are upgraded on successful login.

- The mobile project still needs a committed lockfile, signed builds, and physical-device verification.
- GitHub Actions checks, branch rules, and release artifacts are not configured yet.

- No UML or existing migration history was supplied in the starter workspace. The baseline and subsequent migrations live in `prisma/migrations/`. See `docs/VERIFICATION_STAGE_A.md` for the recorded database checks.
- Pilot currency is IRR, stored as integer minor units. Confirm the market's intended currency unit before production; current demo prices are expressed as IRR amounts.
- Demo cafés use Tehran as sample location data. Confirm launch market and currency formatting before production.
- Café owners can reject accepted orders with a reason. Kitchen staff can accept pending orders and move accepted orders to preparing, then to ready; they cannot reject or settle orders. Cash-at-counter orders start accepted and unpaid; an owner marks payment paid before completing pickup. Customers can cancel only pending orders. Owners can open completed-order receipts; owners and managers can list receipts for their assigned cafés under `/receipts`.
- Modifier option price deltas and availability are editable in the owner menu editor.
- Profile avatars use local storage in development and require S3-compatible storage in production.
- No external payment provider, delivery fulfillment/pricing, dine-in tables, reviews, social feed, café support tools beyond verification, or notifications are included.
- Database-backed race and cross-café access checks require a configured PostgreSQL database and are not claimed as passed until run against it.

## Release checks to run

`npm test` and `npm run lint` check application code. For full workflow and isolation checks, configure PostgreSQL, migrate and seed, then use the seeded accounts above to place an order, change its status from the correct café's staff login, and confirm the second customer cannot open it. Concurrent checkout/update behavior relies on the database unique constraint, serializable transactions, and conditional status updates; it still needs execution against the deployment PostgreSQL version before launch.

## Backlog

Dine-in table sessions, waiter orders, billing and QR ordering; online payments after market/provider selection; delivery rules; favorites, reviews, ratings, maps and recommendations; promotions, events, reservations, analytics; social feed and moderation/privacy controls; push/email notifications; optional loyalty, split bills, and advanced personalization.
