# ADR-0002: Phase 2A identity and access

Status: Accepted for Phase 2A.

## Context

The baseline had bcrypt password hashes, signed session tokens checked against a user version, separate platform grants, and one membership table whose role enum also included `CUSTOMER`. Phase 2A requires Argon2id passwords, server-side revocable sessions, hashed single-use recovery tokens, explicit platform roles, and café-scoped membership authorization without losing current rows.

## Decisions

1. Store `USER` or `ADMIN` on the platform user. The migration copies users with a prior `PLATFORM_ADMIN` grant to `ADMIN`; it retains the legacy grant table and enum for data compatibility.
2. Keep the existing PostgreSQL `Membership` table and expose it as Prisma `CafeMembership`. Add `MANAGER` to its enum. Preserve `CUSTOMER` as a legacy value; it grants no café operation. This avoids destructive membership-table replacement.
3. Generate 32-byte opaque session, reset, and verification tokens. Store SHA-256 token hashes only. Session rows record expiry/revocation and the user session version; logout increments the version and revokes all rows.
4. Password changes rotate the current session while revoking all old sessions. Password resets revoke every session without signing the user back in.
5. Require 12–128 characters for new passwords. Use Argon2id with 64 MiB memory, three passes, and one lane. Verify existing bcrypt hashes only as a compatibility bridge and upgrade after a valid login; never create new bcrypt hashes.
6. Do not block sign-in solely because an account has not yet verified its email. The verification timestamp is recorded for later policy gates; this phase does not define actions that require verification.
7. Keep identity responses generic for missing accounts. New registration and duplicate registration both return the same 202 response. Reset request performs equal-cost Argon2id work whether the account exists or not.
8. Use one authorization guard for platform and café operations. Missing membership in the exact requested café returns 404. A member of that café without the required role receives 403. `MANAGER` can manage the café profile/menu and prepare pickup orders, but cannot manage staff, settle payment, or complete handoff. Waiter membership has no pickup authority.
9. Keep an `EmailSender` interface, use a redacting console sender only in development, and refuse production startup until a production provider adapter is implemented. No provider or credentials are selected in this phase.

## Consequences

Existing non-Argon2id hashes remain until the account signs in successfully, at which point they are upgraded. Existing admin grants map to the new platform role. Existing guest/customer membership rows remain present but are not interpreted as staff permissions. Production deployment remains blocked until provider selection and implementation are completed.
