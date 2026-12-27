# ADR-0010: Signup roles and platform approval

## Status

Accepted for the account-approval release.

## Context

New accounts need a bounded requested role before they can use role-gated product features. Platform administration remains separate from customer, café owner, and café staff access.

## Decisions

- Signup accepts only `CUSTOMER` and `CAFE_OWNER`. `ADMIN`, `MANAGER`, `WAITER`, and `KITCHEN` cannot be selected by a visitor. Staff membership remains a café-owner operation.
- Every account created through password or Google signup starts `PENDING` with one pending `AccountApplication`. Existing accounts are backfilled as `APPROVED` and do not receive an application row.
- Approval or rejection updates the application and user in one transaction. Rejection needs a trimmed reason of 10–1000 characters. Each decision writes an `AuditLog` row and sends a notice through `EmailSender`.
- Authentication runs before the approval guard, which runs before platform permission, requested-role, café membership, and resource checks. Pending and rejected requests return `403` with `APPROVAL_PENDING` or `APPROVAL_REJECTED` on protected APIs.
- Pending users may verify email, view the status page, change their password, and sign out. Rejected users may view the status and decision reason and sign out. A rejected user cannot change a password through the signed-in password-change route.
- An approved `CAFE_OWNER` may create a private café draft. Publication still requires the existing platform café verification operation. The owner's signup application does not grant platform administration.
- Mobile and web use the same signup and approval APIs. Mobile hides customer ordering for pending, rejected, and approved café-owner accounts; the server remains the final authority.
- Add `applications.review` as an explicit platform permission. It is included with the seven existing platform permissions; the owner grant remains separate from café memberships.
- Google signup stores only a hashed, short-lived pending signup token before role choice. It does not create a user, identity, or session until the visitor chooses a permitted role. The callback's `mode` hint controls copy only.

## Schema and migration

- `User` was first created by `20261224171817_init`.
- `PlatformPermission` was first created by `20261226194000_platform_admin_access`.
- Approval status and applications were added in the new append-only migration `20261227020000_account_approval`. No prior migration was edited.

## Consequences

Unapproved identities cannot use order, café-management, account-security, or admin APIs except for the explicit pending-account actions above. Approval decisions are attributable, and customer/owner permissions remain distinct. Email delivery uses the configured sender interface; development notifications use the local outbox.
