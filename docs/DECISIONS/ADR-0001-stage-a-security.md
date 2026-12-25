# ADR-0001: Stage A security defaults

Status: Accepted for Stage A.

Use a persisted User.sessionVersion. Logout increments it, revoking every session for that user. Old tokens without a version are rejected. This deliberately signs out all devices and needs no session token storage.

Use PostgreSQL atomic upserts for shared account/IP authentication limits (5 account attempts and 50 IP attempts per 15-minute window). Count all attempts. Without an explicitly trusted sanitizing proxy, use a shared conservative IP bucket; client-controlled forwarded headers must not bypass limits. Limit JSON bodies to 4096 streamed bytes before hashing. No password reset endpoint exists.

Development seeding is create-only and restricted to localhost database names cafehub_dev or cafehub_test, optionally with a suffix. Production and example passwords are refused.

Order writes lock matching Membership rows inside the transaction. Row locks serialize revocation against the write: revocation committed first denies the action; a write obtaining the lock first completes before revocation. Serializable conflicts fail closed.

At the initial Stage A audit, access to the installed PostgreSQL catalog failed, so the existing migration folders were preserved and ISS-007 remained blocked. On 2026-12-24 the owner confirmed that no project database existed. In a separate disposable cluster, the two duplicate init migrations and the unapplied security delta were consolidated into one baseline generated from the current Prisma schema. A fresh deploy applied one migration, status reported up to date, the live schema drift check found no differences, and the migration-based integration suite passed with 26 tests and zero skips. This supersedes the earlier migration-specific block; the installed PostgreSQL service was not modified.

No Claude tool/model is available in this environment. Review uses installed Caveman/Ponytail guidance and a clearly identified self-performed adversarial pass.
