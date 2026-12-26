# ADR-0005: Google web sign-up

Status: Accepted.

## Decisions

The register and login pages use the same Google start route and callback. No mode hint is needed: the verified provider identity and stored account decide whether to create a user, authenticate a linked user, or require explicit linking.

New Google accounts receive the Google profile name and a random SHA-256 digest prefixed with `!google$` in the password-hash column. This is a deliberately unsupported password format: the password verifier always rejects it, even when submitted verbatim, while preserving the normal hashing workload. It is not a hash of a known password. A local password must be established through password recovery before password-dependent operations or TOTP setup. Existing null-password Google accounts remain compatible; no data backfill or migration is needed.

Preserve ADR-0004's unverified-email behavior: a brand-new Google identity may create an unverified account, with no verified timestamp. It cannot infer an existing account's existence through the verified-email conflict message; an unverified email collision instead returns EMAIL_UNVERIFIED. Existing linked identities authenticate by provider subject.

An existing password account is never linked or logged in by email matching. After a validated Google authentication with a verified email, the callback may explicitly say: "An account with this email already exists. Sign in with your password, then link Google from Account settings." This disclosure is accepted because the provider has authenticated that email holder. It is not exposed by the public email form. Conflict checks remain in the service. Google failures share a neutral presentation and callback redirect status; the pages do not introduce account-dependent color or timing behavior.

Both pages display the same callback messages. Failures return to login, where the visitor can follow the existing password-first instruction. Missing Google configuration disables the button with a reason. Development manual sign-in was confirmed by the owner before this change; no manual sign-up check is claimed for this change.
