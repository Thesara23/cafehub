# ADR-0007: Development email outbox

Status: Accepted.

## Decision

When `NODE_ENV=development`, the email sender appends each verification, password-reset, and account-deletion message as one JSON line in the project-root file `dev-mail/outbox.jsonl`. Each entry records a UTC ISO timestamp, recipient, subject, purpose, and full link. `EMAIL_SENDER_MODE` may be unset or set to `outbox`; unknown values fail startup. Setting `EMAIL_SENDER_MODE=outbox` in production fails startup. The existing production email-sender refusal remains in force.

The console format remains redacted. The outbox file is the only development sender storage for full links, is ignored by Git, and is treated as a secret. `npm run mail:tail` prints up to five entries with each token replaced by a redaction marker and its last six characters. `npm run mail:clear` empties the local file.

## Consequences

The file contains live, single-use tokens and must not be committed, copied into chat, or exposed in logs. Clearing it removes the owner's local copies. It does not revoke the corresponding database token rows; those remain valid until used or expired, and any link copied elsewhere remains usable during that period. Production never writes to the outbox.
