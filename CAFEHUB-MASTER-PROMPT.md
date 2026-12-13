# CaféHub

Build a multi-café web platform for finding cafés, browsing menus, placing orders, and running café operations. Put atmosphere and amenity filters at the center of discovery. The first release is a working pickup pilot. The roadmap adds dine-in, delivery, online payments, reviews, social discovery, and the business and moderation tools that support them.

## Start here

Inspect the repository, local instructions, schema, tests, and any supplied UML. Establish which workflows are working, partial, missing, or contradictory. Reuse working components, preserve existing data and API behavior, and use migrations for schema changes. If the project is empty, bootstrap Next.js with React, strict TypeScript, PostgreSQL, Prisma, and Tailwind CSS. Use a maintained authentication solution and compatible stable dependencies.

Give a brief implementation plan and then build the first release end to end. Record material assumptions and decisions that need owner input. Ask only when an unresolved choice would materially change the workflow, data model, or external integration. Continue work that is independent of the answer. Treat later phases as backlog for this build, and preserve working later-phase features if the repository already has them.

## Architecture and data

Use one responsive web app and a modular backend with public and customer pages, an owner dashboard, a tablet-friendly kitchen queue, and a platform admin area. Add the waiter interface with dine-in. Organize business rules in server-side modules for identity and access, cafés and discovery, menus, orders, settlement, and administration. Keep HTTP handlers thin and document the endpoints clients use. Orders owns checkout and fulfillment transitions. Kitchen and waiter views read and act through those operations. Settlement owns payment records and exposes the checks needed for handoff and billing.

Use PostgreSQL as the source of truth. Model users and sessions separately from café memberships and platform grants. Include café publication and verification, opening hours and temporary closures, structured attributes, menu categories, items and modifier groups, carts, orders and their immutable line-item snapshots, status history, settlement records, and audit entries. Use foreign keys, tenant-scoped uniqueness and relationships where applicable, and indexes for discovery and tenant order queues. Use transactions where business records must change together. Archive menu records that remain historically relevant. Add the entities for later workflows as those features ship.

Keep provider calls behind integration boundaries when needed. Use object storage for uploaded files, with metadata and ownership in PostgreSQL. Make private data inaccessible through public files, endpoints, search, caches, and subscriptions. Use validated inputs, safe data access and rendering, secure session handling, rate limits on sensitive actions, least-privilege credentials, and audit trails for sensitive changes. Keep secrets in environment configuration and omit credentials and unnecessary personal data from logs and responses.

## Roles and access

Authorize every protected read and write on the server against the authenticated actor, action, resource, and relevant café or owner. Deny missing permissions by default. Scope list and detail queries, writes, nested resources, exports, and future subscriptions. Confirm the resource belongs to the café resolved on the server before applying a café grant. A person may hold different memberships at different cafés and can use personal customer features through their own account.

| Actor | Access when the feature is available |
| --- | --- |
| Guest | Search and browse public cafés and menus, open directions, and register or sign in. View published reviews, public posts, media, promotions, and events as those ship. |
| Registered customer | Manage their own account, cart, orders and history. Cancel a pending pickup order they own. Later, manage their own preferences, reservations, favorites and saves, create and manage their content, review eligible cafés, follow and block accounts, receive notifications, and message permitted participants. |
| Café owner | For assigned cafés, create or manage listings, submit them for verification, manage menus and permitted staff memberships, operate pickup orders, record settlement, and complete handoff. Later, manage tables and reservations, publish café content, events and promotions, respond to reviews, and view tenant-scoped reports. |
| Kitchen staff | For assigned cafés, view the queue and essential preparation details, accept or reject pending pickup orders, and mark accepted orders preparing or ready. Later, record item progress and flag preparation issues. Kitchen membership grants preparation permissions only. |
| Waiter | When dine-in ships, operate assigned tables and authorized service areas inside an active café membership. Open sessions, create and submit orders, perform allowed edits, mark items served, request a bill, and close eligible sessions. Grant any ability to record settlement separately. |
| Platform admin | Use explicitly granted platform permissions to verify or suspend cafés and later to moderate reports, manage account status, or administer platform settings. Any access to private records requires a specific, audited support permission and reason. |

Allow owners to grant or revoke only supported staff roles for their own café through a verified account or invitation flow. Limit pilot staff management to kitchen memberships. Ownership and platform grants require separate authority. Revoked or suspended access must be reflected in subsequent protected actions. Audit verification, suspension, membership changes, settlement, and sensitive administrative actions with actor, action, resource, timestamp, and reason where applicable.

## First release

**Accounts and setup.** Implement registration, sign-in, sign-out, session expiration and revocation, basic profile changes, email verification, and password recovery with a documented development mail setup. Use expiring single-use tokens where applicable. Seed two published cafés, separate owner and kitchen accounts, two customers, and a platform verification admin. Include an account with different memberships across the cafés to demonstrate scope. Development seeds must be repeatable and kept out of production.

**Discover cafés.** Let guests search by name, city, and neighborhood, and combine filters for open now, quiet, study-friendly, Wi-Fi, outdoor seating, and wheelchair accessibility. Give listings distinct filter values and at least one unknown amenity. Use validated attribute definitions and distinguish present, absent, and unknown. A positive filter matches attributes marked present. If a wheelchair-accessibility match is owner-reported, label it in the result and on the café page. Reserve the independently verified label for claims with reviewed evidence. Provide public profiles with the address, contacts, description, hours, temporary closures, images where available, menu, and a directions link. Resolve opening hours against the café’s timezone, including overnight hours. Keep manual area search available and use URL-backed filters with paginated results.

**Manage cafés and menus.** Let owners create drafts, submit them for review, edit assigned profiles, and publish approved cafés. Give platform verification admins an approval and rejection screen with reasons, and a way to suspend a café. Treat verification, publication, and pickup acceptance as distinct controls. In the pilot, suspension removes the public listing and blocks new checkout. Existing orders remain visible to authorized customers and staff and can progress under the current order rules. Owners manage category order, item names and descriptions, ingredients, allergens, dietary labels, preparation estimates, images, modifier group rules and prices, and availability. Use bundled or configured images in the pilot. Introduce uploads with the café media features. Keep unavailable items identifiable where shown and prevent adding them to a new order.

**Order and track pickup.** Let a signed-in customer manage a persistent single-café cart with quantities, modifier choices, and bounded preparation notes. Prompt before replacing a cart from another café. Show itemized pricing, review changes at checkout, and submit an ASAP pickup order with pay at pickup. Let the customer see their order number, progress, history, and cancellation or rejection outcome. Use the café’s local operating hours, temporary closures, and explicit pickup setting to validate new orders. Keep visibility and the ability to submit orders independent so closed cafés can still show their menus.

**Fulfill and settle.** Give kitchen staff a tablet-friendly queue organized by state, with timestamps, elapsed time, quantities, modifiers, and preparation notes. Show customer details only when needed for the action. Give owners a scoped order view and controls to record payment received offline and complete handoff. Use authenticated polling with a visible refresh state and recoverable errors for customer tracking and staff queues. Keep completed orders available in authorized history.

## Checkout and order rules

Validate customer and cart ownership, café ownership of all items and options, order eligibility, item availability, quantity limits, applicable modifier group cardinality, and currency. Calculate prices and totals in integer minor currency units on the server. Snapshot item and option names, quantities, unit prices, option adjustments, fees or taxes if configured, and currency and totals. Keep any published price assumptions limited to demo data until launch requirements are configured.

Give the customer a server-derived quote or version tied to the cart. Revalidate it at order creation against a consistent view of cart, menu, and café state. Return a structured conflict and the current quote or unavailable items when the cart, price, or availability changes. Require the customer to review and submit again. Retain the cart when checkout fails.

Use an idempotency key scoped to the customer and checkout operation and enforce uniqueness in the database. A retry of the same request returns the same committed order, including after a lost response. Reuse of that key for a different request returns a conflict. Commit the order, line snapshots, initial history and payment state, and consumption of the checked-out cart revision together. Guard against duplicate consumption even when simultaneous submissions use different keys. Preserve newer cart edits if they fall outside the checked-out revision.

| From | To | Pilot rule |
| --- | --- | --- |
| Checkout | `PENDING` | Server creates the order after authenticated, successful checkout. |
| `PENDING` | `ACCEPTED` or `REJECTED` | Assigned owner or kitchen staff. Provide a reason when rejecting, such as a sold-out item. |
| `PENDING` | `CANCELLED` | Customer who owns the order. |
| `ACCEPTED` | `PREPARING` | Assigned owner or kitchen staff. |
| `PREPARING` | `READY` | Assigned owner or kitchen staff. |
| `READY` | `COMPLETED` | Assigned owner records the handoff after an assigned owner has recorded offline payment received. |

Apply each transition atomically against the expected current state. Record actor, timestamp, previous and new state, and reason where appropriate in the same transaction. Reject stale or illegal transitions. Pilot cancellation ends at acceptance. Define post-acceptance exceptions before enabling them. Handle sold-out items without silently changing submitted lines or prices.

Keep `PAY_AT_PICKUP` settlement distinct from fulfillment. Start unsettled, then record payment received only through the authorized staff operation on a ready order, with amount, currency, method, actor, and time. Make settlement idempotent and enforce the settlement requirement in the server operation that completes the handoff. Rejection and cancellation are terminal for fulfillment. Future online payment failures and refunds belong to payment state.

## Interface and localization

Use an original, warm visual identity with café photography, clear menu pricing, and a filter-first Explore page. Make customer flows work on small screens and kitchen controls usable on a tablet. Include semantic markup, accessible contrast, keyboard navigation, visible focus, and clear form errors. Show loading, empty, retry, stale-data, and confirmation states where relevant. Surface only available actions, backed by server authorization. Keep strings localizable and format money and dates consistently. Support right-to-left layouts if Persian or Arabic is enabled. Keep timezone, launch locale, currency, taxes, and delivery or payment options configurable where used.

## Release checks and handoff

Demonstrate the full guest-to-pickup workflow with seeded accounts, including owner menu edits and approval of a draft café. Run lint, type checks, and automated tests, including integration tests against PostgreSQL and a browser test of the primary workflow. Record actual commands and outcomes. Cover these scenarios:

- Guests can search and browse only public listings and menus. Approval and publication are distinct. Suspension hides the listing and blocks checkout while preserving scoped access to existing orders. Unknown amenities fail positive filters. Open-now results handle overnight hours and closures.
- Customers can sign in, manage a cart, view their own orders, and cancel a pending order. They cannot read or change another customer’s order, even by opening a direct endpoint.
- Staff from Café A cannot list, read, or update Café B’s records without the matching membership and permission. A mixed-role account gets only the permissions belonging to the selected café. Revoked staff access is denied. Kitchen staff cannot settle, complete handoff, or manage pricing. Owners cannot grant platform privileges.
- Concurrent or retried checkout creates a single order for a submitted cart revision. A modified request with a reused key fails. Stale prices or unavailable items reach the review screen before a new order is created.
- Concurrent state changes from the same expected state cannot both succeed. Test acceptance racing cancellation, terminal-state behavior, and handoff before and after settlement. Duplicate settlement does not create multiple records. Editing or archiving a menu item leaves past order details intact.

Deliver the runnable application, migrations, repeatable development seed, environment example, setup and test instructions, and API and permission documentation for the implemented workflows. Include deployment configuration and required integrations, health and error visibility, and database backup and restore guidance appropriate to the release. Report what shipped, actual verification results, what remains unverified, and open owner decisions.

## Roadmap

Implement later releases as complete workflows with their own access rules, migrations, and acceptance tests. Keep unavailable features out of active navigation and clearly communicate any integration dependencies when relevant.

### Discovery, reviews, and recommendations

Expand search across addresses, café types, cuisines, coffee and menu types, and published events. Add full structured filters for vibe, music, price, ratings, distance, indoor and outdoor seating, quiet and study suitability, family and pets, smoking and smoke-free areas, parking, romance and date nights, groups and meetings, live music, sports broadcasts, Wi-Fi and outlets, accessibility, kids’ areas, reservation availability or requirements, and supported fulfillment modes. Add map and list views, nearby and recently viewed cafés, and provider-backed route and travel estimates. Request device location when a person chooses a location-dependent feature, explain the purpose, and keep a manual fallback available. Avoid background location tracking. Show popular, highly rated, and saved results as data becomes available.

Add favorites for cafés and menu items, with personal visibility controls. Add rating distributions, review text and photos, editing and deletion, helpful votes, reports, and café owner responses. Define duplicate and eligibility policy before enabling reviews. Use an actual completed order or eligible visit to support a verified-review label. Start recommendations with explainable rules using selected vibes and music, amenities, distance, ratings, trends, favorites, and other permitted personal or public signals. Use follows, public likes, voluntarily shared visits, and order history only under the relevant visibility and preference rules.

### Dine-in and kitchen operations

Manage table capacity, availability, assignment, occupancy, cleaning, and active sessions. Let authorized waiters open a session, draft and edit orders, send them to the shared kitchen workflow, receive ready updates, mark service, and request a bill. Introduce kitchen item-level progress and problem handling with documented effects on order readiness. Use audited amendments and cancellations for submitted orders. Permit serving before bill settlement. Close the table session only when orders and bills are resolved or an authorized exception is recorded. Add optional café-enabled QR ordering with expiring, revocable table-session access, menu and order tracking, assistance and bill requests. QR access must be limited to the intended session and customer actions.

### Online payments and delivery

Confirm the launch market, provider, currency, tax and pricing rules, and payment timing per fulfillment mode. Use provider-hosted payment or tokenized integration, verified webhooks, idempotency, replay handling, a payment and refund history, reconciliation, and clear failure recovery. Store no raw card details. Define who fulfills delivery, service area, fees, address handling, dispatch, ETA, handoff, and cancellation policy before activation. Add scheduled pickup, reorder, and order support where supported by operations.

### Café growth and reporting

Add official café photos and videos, stories, and announcements. Add eligible coupon and item discounts, percentage or fixed offers, happy hours and seasonal menus with server-validated dates and limits. Add events with bookmarks, registration, reminders, cancellation, and capacity or ticket payment where enabled. Add café reservations with party size, availability, request and confirmation states, modifications, arrivals, and no-shows. Prevent overbooking and over-redemption transactionally. Give owners scoped reports and authorized CSV exports for daily, weekly, monthly, and custom periods. Define sales and refunds, order volume and average value, popular items, peaks, cancellations, returning customers, and feedback using the café’s timezone. Include only authorized, appropriately aggregated customer segments. Add inventory and low-stock workflows if the operating cafés need them.

### Community and platform operations

Build public profiles with usernames, avatars, bios, activity and reviews. Add a paginated feed with recent, followed, trending, recommended, and authentic café content. Support text, photos, and videos with captions and optional café or location tags. Include follows for people and cafés, followers and following lists, likes, comments and replies, edits and deletions by their author, sharing, and private saved posts and videos. Launch blocking, reporting, visibility checks, media validation, and an audited moderation queue alongside public contributions. Add private accounts and follow requests if required by the community policy.

Add participant-only direct messages with unread and read state, permitted links to cafés, menus, and posts, and later optional location sharing and image attachments. Respect block and contact preferences. Add persistent notifications with preferences, deduplication, and read state for orders, staff, café activity, social activity, promotions, messages, and reservations. Deliver live updates through authenticated, scope-checked subscriptions where needed, with reconnect behavior and polling fallback. Add email or push when a workflow needs them.

Expand administration to user and café review, suspension and reactivation, reports, moderation, support cases, scoped access to case evidence, security events, analytics, feature settings, integration health, and recovery operations. Support privacy preferences, account deactivation and deletion requests, and applicable data export. Define retention for order and audit records and rules for redacting personal data. Add optional OAuth or multifactor authentication as account needs evolve.

Keep loyalty, rewards and badges, gift cards and wallets, group ordering, split bills, queue estimates, music playlists, AR, AI-assisted support, and advanced personalization optional.
