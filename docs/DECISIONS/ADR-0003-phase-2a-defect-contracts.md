# ADR-0003: Browser identity response contracts

Status: Accepted by the owner during Phase 2A defect repair.

1. Supersede ADR-0002 decision 7 for registration only: a new account returns 202; an email uniqueness conflict returns 409 with a generic error. The owner explicitly chose duplicate feedback after being informed that a different status permits registration-based account enumeration. Login remains generic.
2. Reset requests return the same 200 body and application headers for existing, missing and throttled addresses. Throttling still prevents token issuance and delivery. A throttled request performs the same Argon2id workload as an admitted request before returning, preventing the previously observed fast-throttle timing signal. This keeps a hashing cost for throttled requests; deployment-level traffic limits remain necessary for resource protection.
3. Keep the existing shared PostgreSQL account and network limits. The browser-facing login route already enforced them in live HTTP reproduction. In direct development mode the network bucket is conservatively shared because the Fetch Request has no trusted socket address. Forwarded addresses are trusted only behind the explicitly configured sanitizing proxy. No untrusted IP header is accepted to bypass the limit.
4. Return Retry-After on login throttling, and display it in the login page. Recovery never returns account-dependent retry headers or styles.
5. Add a functional lower(email) unique index without editing existing migrations. Normalize existing emails only after a collision preflight; stop instead of merging or deleting accounts. Prisma 6 cannot express this functional index in schema.prisma, so the append-only SQL migration owns it.
6. Preserve all 43 existing integration cases. The owner authorized changing only the assertions that conflict with duplicate 409 and reset 200 behavior, including the reset-throttling status assertion. Add separate route and page-feedback regressions.
