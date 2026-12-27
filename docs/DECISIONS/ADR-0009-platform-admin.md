# ADR-0009: Platform administration permissions and audited access

## Status

Accepted for the platform administrator release.

## Context

The platform `ADMIN` role must not grant access by itself. Platform administration is separate from café membership, and sensitive customer records need a permission check and a reason for each view.

## Decisions

- Store permissions in `PlatformPermission` rows with a stable enum code, grant actor and time, and nullable revocation time. Check both `platformRole = ADMIN` and the exact active permission on every protected route.
- Keep platform grants separate from café memberships. Granting platform access does not add or change a café membership.
- Grant these permissions to the selected platform administrator: `users.manage`, `applications.review`, `cafes.verify`, `moderation.review`, `audit.view`, `settings.manage`, `orders.view_justified`, and `messages.view_justified`.
- Require a reason of 10 to 1000 characters for account and café status changes, moderation decisions, and each sensitive record access. Write the actor, action, target, reason, outcome, and time to `AuditLog`.
- On user suspension, revoke all active sessions and block new password login. Restoration permits a new login and does not restore old sessions.
- Use existing café verification state for verify/reject, plus separate suspension fields. No Phase 3 café status model exists yet. Café suspension removes public discovery and blocks new checkout; it does not change existing orders.
- Record moderation decisions as `DISMISSED`, `HIDDEN`, or `REMOVED` on the report. The current platform has no generic content model on which to apply a hide or remove operation.
- Keep the message endpoint behind `messages.view_justified`, record each attempt, and return `501` until message records exist.
- Create a new administrator with the registration password policy and Argon2id. The grant command reads a new password from a hidden prompt, marks that new account email verified for setup, sets platform role `ADMIN`, approval status `APPROVED`, and grants all eight permissions. The command never changes café memberships.
- Report an existing account without changing it unless `--repair` is supplied. Repair sets platform role `ADMIN`, approval status `APPROVED`, and creates or reactivates all eight permission rows in one transaction.
- Require an existing target account to have 2FA enabled before any production grant. A new production account must be created and enroll in 2FA before the grant command runs. In development, 2FA remains recommended.
- Limit successful command output to the target email, user ID, platform role, approval status, and active permission count.
- Make the grant operation idempotent. Write one `PLATFORM_ADMIN_GRANTED` audit row only when the role or permission set changes; the actor is `system:grant-admin`.
- Keep `settings.manage` as an explicit grant, but leave settings controls unavailable until their behavior is defined.

## Consequences

Role-only administrators receive `403` from admin APIs. Revoked flags stop working without changing café memberships. Sensitive access is reviewable through the audit log. Moderation decisions currently record review outcomes but do not mutate a generic target object. Platform settings and message records remain unimplemented.

