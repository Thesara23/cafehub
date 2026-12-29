# CaféHub architecture

## Runtime shape

CaféHub has one modular server and two clients: a responsive Next.js web app and an Expo/React Native app. Both use the same HTTP API. The Next.js App Router route handlers are the transport boundary; server-side domain modules own decisions and PostgreSQL transactions. Prisma is the database adapter. Uploaded media will use object storage when that workflow is approved; it is not part of this phase.

```text
Web pages / Expo app
        │ HTTP (cookie on web, bearer token on mobile)
        ▼
Next.js route handlers (parse request, map response)
        ▼
Domain services (identity, authorization, orders, café operations)
        ▼
Repositories (Prisma queries and transaction composition)
        ▼
PostgreSQL
```

Current ordering and café-management handlers predate the service split; Phase 2A places identity operations behind services and repositories and applies the shared authorization guard at the existing protected boundaries. Moving the remaining baseline operations into services is a separate refactor, not a Phase 2A feature.

## Identity and authorization

- `User` is platform identity. `platformRole` is either `USER` or `ADMIN`; it is never accepted from a client.
- `CafeMembership` maps to the existing PostgreSQL `Membership` table. Membership is scoped to one café and uses `OWNER`, `KITCHEN`, `WAITER`, or `MANAGER`. The legacy `CUSTOMER` enum value remains only to preserve existing rows; it does not grant staff access.
- Existing `PlatformGrant` records are retained for historical compatibility. The migration copies their effective admin status to `User.platformRole`; runtime authorization reads the user role.
- Web sessions use an HttpOnly cookie. Expo sends the same opaque session token as a bearer token. A session is 32 cryptographically random bytes; PostgreSQL stores only its SHA-256 hash, expiry, revocation time, and the user's `sessionVersion` at issuance.
- Logout revokes all of the user's sessions and increments `sessionVersion`, preserving Stage A's all-device logout behavior. Password reset does the same. Password change revokes old sessions and creates a fresh session for the current client.
- New passwords use Argon2id. Existing bcrypt hashes are verified only for migration compatibility and upgraded to Argon2id on successful login.
- Reset tokens expire after 30 minutes; verification tokens after 24 hours. Issuing another token consumes older unused tokens. Consumption is atomic and single-use.
- Login and reset requests use generic responses. Unknown login addresses perform an Argon2id workload comparable to a password verification; reset requests run equal-cost password work for known and unknown addresses.
- One server guard checks active identity, platform role, and exact-café membership. An absent café membership is returned as 404. A role present at that café but lacking the requested action is 403.

## Café role policy

| Action | OWNER | MANAGER | KITCHEN | WAITER | USER |
| --- | --- | --- | --- | --- | --- |
| Manage café profile, menu and pickup settings | Yes | No | No | No | No |
| Read pickup queue | Yes | Yes | Yes | No | No |
| Accept pending; advance accepted to preparing and preparing to ready | Yes | No | Yes | No | No |
| Reject accepted orders with a reason | Yes | No | No | No | No |
| Manage staff membership | Yes | No | No | No | No |
| Mark pickup payment paid (settle) | Yes | No | No | No | No |
| Complete pickup handoff | Yes | No | No | No | No |
| List café receipts and view individual receipts | Yes | Yes | No | No | Own receipt only |
| Platform verification/moderation | No | No | No | No | ADMIN only |

Cash-at-counter orders start `ACCEPTED` and remain unpaid until the OWNER marks payment paid. Receipt snapshots are created when a paid order reaches `COMPLETED`; customers can read only their own receipts. Owners and managers can list receipts for assigned cafés through `GET /api/cafes/[id]/receipts`. Waiter access remains reserved for a later dine-in workflow. A waiter membership alone grants no pickup or other café operation.

## Identity email delivery

The server depends on an `EmailSender` interface. Development prints recipient and the email link with the token replaced by `[REDACTED:<last-six>]`. Tests use an injected sender. No production provider exists; the production server refuses to start until a production sender is implemented and configured. Provider, sender domain, and delivery policy are deployment decisions for a later change.

## Phase 2B identity data

- Google provider subjects live in `GoogleIdentity`; account linking is explicit and requires password re-entry. OAuth state and nonce hashes, plus an encrypted PKCE verifier, live in short-lived `OAuthTransaction` rows.
- TOTP secrets use AES-256-GCM with `CAFEHUB_IDENTITY_ENCRYPTION_KEY`. Recovery codes and short-lived pending challenges are stored only as SHA-256 hashes. TOTP counters update atomically to reject replay.
- Account deletion preserves business order snapshots, redacts user-authored notes and audit details, removes linked identity and recovery records, and revokes sessions. An owner cannot delete while they are sole owner of a published and verified café.
- Data exports select only the requesting account's own data and omit authentication material and staff notes. A database timestamp enforces a 24-hour limit.
- `emailNotificationsEnabled` and `marketingEnabled` are the only preference fields. Profile visibility and social privacy controls wait for Phase 5.

## Data ownership

- PostgreSQL owns accounts, memberships, sessions, tokens, cafés, menus, orders, snapshots, state events, and admin audit records.
- Orders owns checkout and fulfillment transitions. It uses integer minor currency units, immutable order-line snapshots, idempotency, and expected-state writes.
- Session and recovery tokens are not stored in raw form. Passwords are never returned or logged.
- `.env` is local and ignored. `DATABASE_URL` is the development connection; `TEST_DATABASE_URL` is the isolated test connection. Integration runners reject a non-loopback or non-`cafehub_test*` target before reset.

## Deployment and unresolved integrations

The current target is PostgreSQL with a Next.js Node.js server and Expo clients. Hosting, HTTPS domain, production email provider, storage provider, maps provider, payment market/provider, and mobile signing credentials are not configured in this repository. Do not enable a production identity flow until an email provider adapter is added.
