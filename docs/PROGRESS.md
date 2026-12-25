# CaféHub progress

Statuses: TODO / IN_PROGRESS / DONE / BLOCKED. DONE requires recorded evidence for the phase gate. Existing partial source does not mark a whole phase complete.

The following phase sequence is proposed for review; no pre-existing Phase 0–11 specification was supplied.

| Phase | Status | Scope and completion gate |
| --- | --- | --- |
| 0 | DONE | Repository inspection and planning scaffold created; ambiguities recorded. No runtime certification. |
| 1 | DONE | Stage A baseline, local database connectivity, migrations, seed guard and integration checks are recorded in VERIFICATION_STAGE_A.md. |
| 2 | DONE | Define conventions and architecture; populate CONVENTIONS.md, ARCHITECTURE.md and ADRs. |
| 3 | DONE | Phase 2A: registration, login/logout, reset/verification, password change, platform and café roles, shared authorization, and identity tests. Migration, unit/integration evidence, typecheck/build, and seeded role checks are recorded in CAFEHUB-STATUS.md. Production email delivery remains gated on a provider decision. |
| 4 | TODO | Complete discovery, hours, attributes, café/menu management, publication and verification/suspension. |
| 5 | TODO | Complete persistent carts, checkout review, idempotency, snapshots and customer pickup tracking. |
| 6 | TODO | Complete kitchen preparation, owner settlement/handoff and scoped operational history. |
| 7 | TODO | Complete mobile role screens, design/accessibility states and Next.js PWA installation behavior. |
| 8 | TODO | Deliver discovery growth: favorites, reviews, maps and rule-based recommendations with agreed policies. |
| 9 | TODO | Deliver dine-in tables, waiter sessions, billing and QR ordering as a complete workflow. |
| 10 | TODO | Stage social/growth/integrations: media, feed, messaging, moderation, notifications, reservations, promotions and analytics; payments/delivery only after decisions. Split into approved increments. |
| 11 | TODO | Production hardening, CI, staging HTTPS, backups, device checks, signed APK/AAB/iOS beta, release artifacts and store preparation. |

Phase sequencing and later-feature release scope await owner confirmation. Runtime, database, external provider and signing dependencies are recorded in PROJECT_MASTER.md. Phase 3 (Phase 2A identity) is complete; later phases have not started.

