# CaféHub project master

## Vision

Deliver a social café discovery, ordering, and restaurant operations platform with consistent mobile and web experiences. Atmosphere and amenity discovery are central. Preserve working behavior and business records.

## Target platforms

- Expo/React Native for Android and iOS, sharing the server API.
- Next.js responsive web app with PWA installation as a target, not a verified existing capability.
- Android APK for internal installs and AAB for store delivery; iOS beta through TestFlight.
- Windows desktop packaging is outside the current release.

## Scope

The first production candidate completes the pickup workflow on web and mobile: public discovery, explicit unknown amenities, directions, accounts, café memberships, owner café/menu/staff management, verification and suspension, persistent single-café carts, server checkout, progress polling, kitchen preparation, owner settlement and handoff. Include recoverable errors, accessible navigation, deployment documentation, migrations, seeds, and recorded release checks.

Orders owns creation and transitions. Prices use integer currency units and immutable snapshots. Checkout retries use database uniqueness and idempotency; concurrent transitions use expected state. Cash-at-counter orders start `ACCEPTED` and remain unpaid until an OWNER marks them paid through settlement. An OWNER may reject an accepted order with a reason; rejected orders do not receive receipts. Completing a paid pickup creates one immutable receipt from stored totals and item snapshots. Customers may cancel pending orders only.

The longer product scope includes favorites, reviews, maps, recommendations, dine-in tables and waiter workflows, QR ordering, payments and refunds, delivery, promotions, reservations, events, analytics, social posts/media/follows/comments/saves/sharing, messaging, notifications, privacy and moderation. Deliver these as complete later workflows with their own release gates.

## Phase 2B identity extras

Phase 2B adds Google sign-in on web, password-confirmed account linking, TOTP and recovery codes, account deletion confirmation, a rate-limited own-data export, and email/marketing preference controls. Mobile shares the login and TOTP API; Google mobile sign-in remains deferred to mobile platform work. Profile visibility and social privacy controls remain deferred to Phase 5, when social profiles and feed features exist. No production email sender or Google credentials are configured in this repository yet. Password sign-in remains always available; Google is optional because reachability depends on the user's network.

## Out of scope for the pickup release

Online payments until market/provider decisions; delivery until fulfillment/pricing decisions; dine-in and social features until their full workflows and controls are defined. Loyalty, split bills, gift cards, AR and advanced personalization remain optional. No original music or audio is needed for this planning step.

## User roles

Platform role and café membership are separate. Every signed-in account starts as platform `USER`. `ADMIN` is a platform-level assignment. Café roles exist only on a `CafeMembership` for the exact café.

| Role | Intended permissions |
| --- | --- |
| Guest | Signed out; browse public cafés and menus, directions, registration and sign-in. |
| USER (platform) | Signed-in customer account; only the account's own orders and identity actions. No café or admin privileges by default. |
| OWNER (café) | Assigned cafés only: profiles and menus, staff membership, pickup queue and preparation, reject accepted orders with a reason, mark pickup payment paid, complete handoff, and view café receipt lists and individual receipts. |
| MANAGER (café) | Assigned café only: read staff and pickup orders, read pickup status, and view café receipt lists and individual receipts. Cannot reject or settle orders, or change café profile, menu, pickup settings/hours, or staff. |
| KITCHEN (café) | Assigned café only: read pickup orders; accept pending orders, move accepted orders to preparing, then preparing orders to ready. Cannot reject, settle, or view receipts. |
| WAITER (café) | Membership reserved for a future dine-in workflow. No pickup queue, café management, settlement, or handoff access in this release. |
| ADMIN (platform) | Explicit platform verification and later moderation actions. Private support access needs a separate audited permission. |

Customers can read only their own orders and cancel them while pending. A platform admin does not gain café operation access from the platform role alone. Every protected operation checks the signed-in actor, required action, and exact café on the server; inaccessible café resources return 404.

Identity, café membership and platform role are distinct. Authorize every protected operation on the server against actor, action, resource and café. Legacy platform grants are retained for data compatibility while effective admin role is migrated onto User.

Demo seed definitions include owner@cafehub.test, admin@cafehub.test and customer@cafehub.test plus second-café/kitchen/isolation fixtures. A guest is not a stored login. These seeded accounts are development fixtures only.

## Repository and current implementation findings

- Source is at C:/Users/hp/Documents/Codex/2026-12-12/caf-hub-build-a-multi-caf.
- `src/app/` contains the responsive Next.js web app, HTTP routes, owner management, kitchen queue and admin verification. `mobile/App.js` implements discovery, menus, sign-in, pickup checkout, tracking and cancellation.
- `src/lib/identity/` implements identity services, persistence, Argon2id password hashing, opaque hashed sessions, recovery tokens, and the redacting development EmailSender.
- Web accounts support registration, login/logout, reset request/confirmation, email verification, and password change. Expo continues to use the same bearer-token API without new mobile screens.
- Prisma stores users, exact-café memberships, legacy platform grants, sessions, reset/verification tokens, cafés, menus, orders/snapshots/events, and café audit logs. Hours, persistent carts, social content, and dine-in entities remain absent.
- Authentication uses HTTP-only cookie sessions on web and opaque bearer tokens on Expo. PostgreSQL stores only SHA-256 token hashes and checks session version and revocation on each protected request.
- Stage A consolidated migration history and recorded local database connectivity. Phase 2A added an append-only identity migration; current migration and test evidence is in `CAFEHUB-STATUS.md` and `docs/TESTING_STAGE_A.md`.
- Root package lock exists; mobile lockfile is absent. EAS preview/production profiles exist; signed artifacts, staging deployment and physical-device verification are not recorded.
- PWA manifest/service-worker implementation was not found in application source. Responsive web does not establish PWA readiness.
- Git history is authoritative for local and cached remote revisions. Remote is configured as Thesara23/cafehub; live GitHub synchronization was not verified in this step.
- Existing docs include README.md, CAFEHUB-MASTER-PROMPT.md, CAFEHUB-STATUS.md and two mobile roadmap/master-prompt documents. Some older status statements are stale.
- Design direction is espresso/terracotta/cream, editorial headings and cards. AGENTS.md references the Figma Make Mobile app project. No local UML or Figma source export was found among project design documents. The external Figma was not re-inspected in this documentation step.
- Generated dependencies, caches, .next output, archive bundles and Git internals are not authored application source. Secrets were not reproduced in these documents.

## Verification boundary

Phase 2A was verified with unit and PostgreSQL integration tests, TypeScript checking, a production build, and the development database migration/status/drift checks. These checks do not certify a production deployment, external email delivery, native mobile package, or app-store release. See `CAFEHUB-STATUS.md` for current results.

## Planning authority

Use CAFEHUB-MASTER-PROMPT.md for detailed business requirements and this document for the current planning baseline. PROGRESS.md proposes Phase 0–11 because no authoritative twelve-phase definition was supplied. `CONVENTIONS.md` and `ARCHITECTURE.md` now describe the current boundaries; accepted choices are recorded in numbered ADRs under `DECISIONS/`.

## Open Questions

1. Do the proposed Phase 0–11 names and gates match your intended process, or is there an existing phase specification?
2. Which social, dine-in and café growth workflows must ship in the first public version rather than later releases?
3. Is the launch market Iran, should prices display IRR or toman, and what languages, RTL, tax and timezone rules apply?
4. Who owns hosting, the HTTPS domain, Expo project, Android signing and Apple Developer/App Store Connect accounts?
5. Should every operational role be supported on mobile at launch, including kitchen tablet workflows?
6. What approved Figma screens/source exports define the final design and missing operational states?
7. Does PWA scope include offline catalog access, and what behavior is expected when ordering loses connectivity?
8. What post-acceptance cancellation policy should owners have?
9. Which providers and policies govern email, maps, storage, payments, delivery, reviews, privacy, moderation and retention when those phases activate?
10. Does the GitHub connection currently grant this workspace access to the private Thesara23/cafehub repository?
11. Which production email sender and sending domain should be selected before production identity flows can start?

