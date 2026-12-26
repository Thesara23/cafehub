# ADR-0004: Phase 2B identity extras

Status: Accepted for Phase 2B.

The requested ADR-0003 identifier is already assigned to the owner-approved Phase 2A response contracts. This decision uses the next free identifier to keep ADR numbers unique.

## Context

Phase 2B adds provider sign-in, stronger account protection, and privacy actions to existing web and mobile identity APIs. Existing accounts, order history, café memberships, sessions, and Phase 2A migrations must remain usable.

## Decisions

1. Implement Google web sign-in with Authorization Code, PKCE S256, state, nonce, exact redirect URI, and ID-token signature verification against Google JWKS. Store transaction state and nonce as SHA-256 hashes and encrypt the verifier. Consume each transaction once and expire it after five minutes. Do not implement Google sign-in in Expo yet.
2. Do not link Google to an existing account by matching email. Require an authenticated password account and password re-entry before linking. Reject a Google subject already linked to another user. Set a new Google user's verified timestamp only when Google's signed `email_verified` claim is true.
3. Use TOTP with a 30-second step and accept the current step plus one adjacent step. Encrypt TOTP secrets with AES-256-GCM and `CAFEHUB_IDENTITY_ENCRYPTION_KEY`. Persist only SHA-256 hashes of recovery codes and pending challenges. Track the last accepted TOTP counter atomically to reject replay. Pending sign-in challenges expire after five minutes. Generate ten recovery codes only after the authenticator confirms setup, and return them once.
4. Require a local password to enable and disable TOTP. Disable also requires a fresh TOTP code. This avoids enabling a factor that a Google-only account cannot later disable with the required password proof. Google-only accounts need a local password reset before TOTP enrollment; real email delivery remains a deployment dependency.
5. Require an emailed deletion confirmation token valid for 30 minutes. In one serializable transaction, check ownership, consume the token, revoke sessions, remove identity and recovery material, redact notes and audit details, and replace the user's name and email with non-identifying values. Preserve order and line snapshots for business records. Treat a café as active for the sole-owner gate when it is both published and verified. Do not consume the deletion token when the gate refuses; the owner can retry after transferring ownership.
6. Export only the requesting user's account, memberships, linked provider metadata, and own order snapshots and status history. Omit hashes, tokens, TOTP secrets, recovery codes, and staff event notes. Reserve exports atomically once per 24 hours.
7. Store only current preference fields: email notifications and marketing. Defer profile visibility and social privacy controls to Phase 5, when the features they govern exist.
8. Use the existing rate limiter for OAuth start/callback, account linking, two-factor setup/confirmation/disable/verification, deletion request/confirmation, and export. Use a short-lived HttpOnly cookie for Google sign-in's pending 2FA challenge; the mobile client sends the same challenge through the shared API.
9. Keep the development EmailSender redacting confirmation links to their last six token characters. Do not add a production email provider in this phase. Production email delivery remains blocked until a provider is selected and implemented.

## Consequences

The append-only `20261226040000_phase2b_identity_extras` migration adds provider, OAuth, pending 2FA, recovery-code, deletion-token, preference, and export state. Changing the encryption key makes stored TOTP secrets and unfinished OAuth transactions unreadable; preserve the key across deployments and plan a deliberate rotation procedure before rotating it.

