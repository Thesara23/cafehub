# CaféHub feature inventory

The first platforms are responsive web and Expo for iOS and Android. Both use the same PostgreSQL backend. The mobile app includes discovery, café menus, sign-in, pickup checkout, order tracking, and pending cancellation. Owner, kitchen, admin, registration, password recovery, email verification, and password change screens are available on web. Mobile uses the same identity API; no new mobile screens were added in Phase 2A. No signed APK, AAB, or iOS build has been produced.

The Figma design guides the espresso and terracotta palette, cream background, editorial typography, cards, and compact navigation. The prototype's café photos, maps, ratings, story feed, reviews, notifications, delivery, and dine-in screens are still future work. The initial customer views use café illustrations and the real catalogue without prototype data.

| Area | Implemented in the web pilot | Still requested |
| --- | --- | --- |
| Accounts and roles | Registration with generic duplicate-error feedback, login and logout; Argon2id passwords; hashed opaque revocable sessions; single-use email verification and password-reset tokens; password change; USER/ADMIN platform roles; OWNER/MANAGER/KITCHEN/WAITER café memberships; exact-café authorization | OAuth/social login, two-factor authentication, account deletion/export/privacy, invitations and staff-role administration, real email delivery |
| Café discovery | Public café and menu pages, name and city search, quiet, Wi-Fi, outdoor seating and accessibility filters, explicit unknown values, directions | Neighborhood and open-now search, hours and closures, study filters, maps and nearby results, favorites, verified accessibility evidence, reviews and recommendations |
| Menus and café operations | Owner edits for café profiles, amenities, categories, items, availability, prices and modifiers | Draft and publication workflow, pickup availability controls, café photos, allergens and dietary labels, staff management |
| Pickup and checkout | Single-café selection while viewing the menu, server pricing and review, pay at pickup, polling, pending customer cancellation, order snapshots and unique checkout keys | Persistent cart, richer order history and review, hours-aware checkout, scheduled pickup and reorder |
| Staff fulfillment | Café-scoped live queue; owners, managers and kitchen staff can prepare orders; only owners can settle pickup payment and complete handoff | Owner history, accepted-order cancellation policy, table and waiter workflows, shared bills and QR ordering |
| Payments and delivery | Pay-at-pickup settlement state | Provider and launch market decisions, online payments, refunds and reconciliation, delivery fees and dispatch |
| Admin and moderation | Platform ADMIN can verify and revoke café verification with audit entries; platform role is separate from café memberships | Draft review with reasons, suspension, more granular grants, moderation and audited support workflows |
| Community and café growth | Planned | Social profiles, feed, follows, posts and media, comments, likes, saves, sharing, messaging, blocking, reports, notifications, promotions, events, reservations and analytics |
| Optional | Planned | Loyalty, gift cards, split bills, group orders, and advanced personalization |

## Source map

- `src/app/` contains the responsive Next.js web screens and HTTP routes. The main stylesheet is `src/app/styles.css`.
- `src/lib/` contains authentication, access checks, order rules, and the PostgreSQL integration tests.
- `src/lib/identity/` contains identity services, Prisma repositories, Argon2id/token utilities, and the redacting development EmailSender.
- `mobile/` contains the Expo app and its development setup instructions.
- `prisma/` contains the PostgreSQL schema, generated baseline migration, and development seed for Roshan House and Blue Door Coffee.
- `docs/` contains the release roadmap and build master prompt.
- `README.md` and `.env.example` describe local setup. `CAFEHUB-MASTER-PROMPT.md` contains the full product brief and roadmap.

## Phase 2B identity extras update

Phase 2B implementation is in place. Web Google OAuth uses authorization code and PKCE with state, nonce, issuer/audience/expiry/signature checks, and mocked-provider tests. Existing accounts link Google only after password re-entry. TOTP with hashed one-use recovery codes works through web and mobile login; pending challenges do not create full sessions. Account deletion requires a confirmation token, blocks sole ownership of a published and verified café, anonymizes account identity, removes identity credentials, and revokes sessions. Own-data export is limited to once per 24 hours. Preferences cover email notifications and marketing only.

Verification: 14 unit tests passed; 58 PostgreSQL integration tests passed with 0 skipped. The integration runner reset only `cafehub_test` and applied all four migrations from scratch. `cafehub_dev` received `20261226040000_phase2b_identity_extras`; Prisma reports it up to date. Typecheck, lint, and production build passed. Exact evidence and changed-file summary are in `docs/VERIFICATION_PHASE_2B.md`.

The live Google account check is blocked because `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` are not configured in the local `.env`. Google protocol tests used mocked token and JWKS endpoints. Production email delivery also remains unavailable until a provider is selected and implemented. No Phase 3 work started.

## Verification

Latest Phase 2A defect verification: 14 unit tests and 47 PostgreSQL integration tests passed with 0 failures and 0 skips; the integration runner reset `cafehub_test` and applied all three migrations. Case-insensitive email uniqueness is enforced in PostgreSQL, duplicate registration returns 409 by owner decision, reset requests return a uniform 200 with neutral feedback, and login throttling supplies a retry time. Raw HTTP and cookie replay evidence is in `docs/VERIFICATION_PHASE_2A_FIX.md`. TypeScript check and production build passed. `cafehub_dev` migration status is up to date and its schema drift check found no differences. Development seed ran successfully without resetting existing café/menu data. Production startup intentionally refuses until a real email provider adapter is added.
