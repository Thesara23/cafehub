# CaféHub feature inventory

The first platforms are responsive web and Expo for iOS and Android. Both use the same PostgreSQL backend. Signup offers CUSTOMER or CAFE_OWNER on web and mobile; new accounts wait for platform approval. Approved customers can order, approved café owners can create private drafts, and café staff remain assigned to individual cafés. Web and mobile sign-in share server-side sessions and the same approval checks. No signed APK, AAB, or iOS build has been produced.

The Figma design guides the espresso and terracotta palette, cream background, editorial typography, cards, and compact navigation. The prototype's café photos, maps, ratings, story feed, reviews, notifications, delivery, and dine-in screens are still future work. The initial customer views use café illustrations and the real catalogue without prototype data.

| Area | Implemented in the web pilot | Still requested |
| --- | --- | --- |
| Accounts and roles | Registration with required CUSTOMER/CAFE_OWNER choice and platform approval; Google signup waits for the same choice; login/logout, password show/hide, Argon2id, hashed revocable sessions, email verification, password reset/change, USER/ADMIN permissions, and café-scoped OWNER/MANAGER/KITCHEN/WAITER memberships | More identity providers, production email delivery, invitations and staff assignment UI |
| Café discovery | Public café and menu pages, name and city search, quiet, Wi-Fi, outdoor seating and accessibility filters, explicit unknown values, directions | Neighborhood and open-now search, hours and closures, study filters, maps and nearby results, favorites, verified accessibility evidence, reviews and recommendations |
| Menus and café operations | Approved café owners can create private café drafts and manage assigned café profiles, amenities, categories, items, availability, prices and modifiers | Café photos, allergens, dietary labels, staff invitations and assignment UI |
| Pickup and checkout | Server-priced pickup checkout, persistent signed-in cart, pay at pickup, polling, pending customer cancellation, order snapshots, and unique checkout keys | Richer order history and review, scheduled pickup and reorder |
| Staff fulfillment | Café-scoped live queue; owners, managers and kitchen staff can prepare orders; only owners can settle pickup payment and complete handoff | Owner history, accepted-order cancellation policy, table and waiter workflows, shared bills and QR ordering |
| Payments and delivery | Pay-at-pickup settlement state | Provider and launch market decisions, online payments, refunds and reconciliation, delivery fees and dispatch |
| Admin and moderation | Applications, user search/suspension/restoration, café review/suspension, moderation decisions, audit search and justified order access are gated by eight exact permissions and audited. Message access is a guarded `501` placeholder. | Platform settings controls, applying hide/remove decisions to generic content, message records and support cases |
| Community and café growth | Planned | Social profiles, feed, follows, posts and media, comments, likes, saves, sharing, messaging, blocking, reports, notifications, promotions, events, reservations and analytics |
| Optional | Planned | Loyalty, gift cards, split bills, group orders, and advanced personalization |

## Source map

- `src/app/` contains the responsive Next.js web screens and HTTP routes. The main stylesheet is `src/app/styles.css`.
- `src/lib/` contains authentication, access checks, order rules, and the PostgreSQL integration tests.
- `src/lib/identity/` contains identity services, Prisma repositories, Argon2id/token utilities, and the redacting development EmailSender.
- `src/lib/platform-admin/` contains platform permission, service, and repository logic. Admin API routes apply the exact permission guard.
- `mobile/` contains the Expo app and its development setup instructions.
- `prisma/` contains the PostgreSQL schema, generated baseline migration, and development seed for Roshan House and Blue Door Coffee.
- `prisma/migrations/20261226194000_platform_admin_access/` adds platform permission flags, audit records, moderation reports, and suspension fields.
- `prisma/migrations/20261227020000_account_approval/` adds approval status, requested account role, and pending applications; earlier additive migrations remain unchanged.
- `docs/` contains the release roadmap and build master prompt.
- `README.md` and `.env.example` describe local setup. `CAFEHUB-MASTER-PROMPT.md` contains the full product brief and roadmap.

## Phase 2B identity extras update

Phase 2B implementation is in place. Web Google OAuth uses authorization code and PKCE with state, nonce, issuer/audience/expiry/signature checks, and mocked-provider tests. Existing accounts link Google only after password re-entry. TOTP with hashed one-use recovery codes works through web and mobile login; pending challenges do not create full sessions. Account deletion requires a confirmation token, blocks sole ownership of a published and verified café, anonymizes account identity, removes identity credentials, and revokes sessions. Own-data export is limited to once per 24 hours. Preferences cover email notifications and marketing only.

Verification: 14 unit tests passed; 58 PostgreSQL integration tests passed with 0 skipped. The integration runner reset only `cafehub_test` and applied all four migrations from scratch. `cafehub_dev` received `20261226040000_phase2b_identity_extras`; Prisma reports it up to date. Typecheck, lint, and production build passed. Exact evidence and changed-file summary are in `docs/VERIFICATION_PHASE_2B.md`.

Google protocol tests use mocked provider responses. A live network-specific sign-in was not run for the signup approval change. Production email delivery also remains unavailable until a provider is selected and implemented. No Phase 3 work started.

## Platform administration

Signup roles and approval now use `applications.review`; the platform owner account in `cafehub_dev` was repaired as `ADMIN`, approved, with eight active permissions. Web and mobile show role-appropriate routes after approval. Current control-panel gate and route evidence are in `docs/VERIFICATION_CONTROL_PANEL.md`; decisions are in `docs/DECISIONS/ADR-0009-platform-admin.md` and `ADR-0010-signup-roles-and-approval.md`.

## Verification

Latest Phase 2A defect verification: 14 unit tests and 47 PostgreSQL integration tests passed with 0 failures and 0 skips; the integration runner reset `cafehub_test` and applied all three migrations. Case-insensitive email uniqueness is enforced in PostgreSQL, duplicate registration returns 409 by owner decision, reset requests return a uniform 200 with neutral feedback, and login throttling supplies a retry time. Raw HTTP and cookie replay evidence is in `docs/VERIFICATION_PHASE_2A_FIX.md`. TypeScript check and production build passed. `cafehub_dev` migration status is up to date and its schema drift check found no differences. Development seed ran successfully without resetting existing café/menu data. Production startup intentionally refuses until a real email provider adapter is added.

## Roadmap preview

The web navigation links to /preview. This bilingual demo uses sample data for discovery, growth, community, notifications, and extras. Photo and video previews stay in the browser. The existing operational moderation queue remains separate.

## Audit follow-up

Seed reruns preserve existing roles, memberships, café settings, hours, and menu data. The staff queue sends only the fields it needs and shows actions supported by the caller role. Concurrent recovery and verification requests are serialized per account. See `docs/TESTING_STAGE_A.md` for test database setup.
