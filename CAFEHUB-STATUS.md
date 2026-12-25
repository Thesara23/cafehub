# CaféHub feature inventory

The first platforms are responsive web and Expo for iOS and Android. Both use the same PostgreSQL backend. The mobile app includes discovery, café menus, sign-in, pickup checkout, order tracking, and pending cancellation. Owner, kitchen, admin, registration, password recovery, email verification, and password change screens are available on web. Mobile uses the same identity API; no new mobile screens were added in Phase 2A. No signed APK, AAB, or iOS build has been produced.

The Figma design guides the espresso and terracotta palette, cream background, editorial typography, cards, and compact navigation. The prototype's café photos, maps, ratings, story feed, reviews, notifications, delivery, and dine-in screens are still future work. The initial customer views use café illustrations and the real catalogue without prototype data.

| Area | Implemented in the web pilot | Still requested |
| --- | --- | --- |
| Accounts and roles | Generic registration, login and logout; Argon2id passwords; hashed opaque revocable sessions; single-use email verification and password-reset tokens; password change; USER/ADMIN platform roles; OWNER/MANAGER/KITCHEN/WAITER café memberships; exact-café authorization | OAuth/social login, two-factor authentication, account deletion/export/privacy, invitations and staff-role administration, real email delivery |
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

## Verification

Phase 2A verification: 12 unit tests and 40 PostgreSQL integration tests passed with 0 failures and 0 skips; the integration runner reset `cafehub_test` and applied both migrations. TypeScript check and production build passed. `cafehub_dev` migration status is up to date and its schema drift check found no differences. Development seed ran successfully without resetting existing café/menu data. Production startup intentionally refuses until a real email provider adapter is added.
