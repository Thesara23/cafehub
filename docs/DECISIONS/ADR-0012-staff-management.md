# ADR-0012: Café staff management

## Status

Accepted.

## Decisions

- An OWNER membership may list, add, change, and remove staff for that exact café. A MANAGER membership may list staff only. Staff mutations authorize with the café-scoped owner guard in the server.
- Staff routes assign, change, and remove only KITCHEN, WAITER, and MANAGER. OWNER memberships cannot be changed through staff routes. The existing owner workflow remains responsible for ownership.
- Adding staff requires an existing APPROVED account. This workflow does not create accounts. One non-owner staff membership per account and café is allowed; customer membership may coexist.
- An owner membership is protected from staff removal or demotion. This necessarily protects a café's last OWNER as well.
- Every successful add, role change, and removal writes one `AuditLog` row in the same transaction. The details record café, target user, old role, and new role.
- Add requests are limited to 20 per owner per hour, across cafés, using the existing `AuthRateLimit` table.
- Memberships had no join timestamp. The new `joinedAt` column defaults existing rows to migration time; those pre-existing dates are approximate. New membership dates are recorded when the row is created.

## Consequences

Managers can view café staffing without receiving mutation controls or server permission. Cross-café routes return 404. A role change conflicts if the target already has that role at the same café.
