# ADR-0006: Google ID-token verification through tokeninfo

Status: Accepted.

## Decision

Use `https://oauth2.googleapis.com/tokeninfo` as the default Google ID-token verifier. Google verifies the token signature. CaféHub then checks the returned claims locally: accepted Google issuer, exact audience match with `GOOGLE_CLIENT_ID`, `azp` match when present, unexpired `exp`, `iat` no more than 60 seconds in the future, the single-use OAuth nonce hash, and required subject and email claims. `email_verified` continues to follow ADR-0004 and ADR-0005: a new account may remain unverified, linking requires a verified email, and an unverified email conflict is rejected.

Keep the JWKS verifier available by setting `GOOGLE_ID_TOKEN_VERIFY_MODE=jwks`. The default is `tokeninfo`; the only valid settings are `tokeninfo` and `jwks`. Startup fails for any other value. The callback and account business rules use the same verifier interface and do not branch on the selected implementation.

## Tradeoffs and handling

- Google, rather than CaféHub, verifies the token signature in tokeninfo mode.
- Each sign-in makes one additional HTTPS request to Google. Results are not cached across requests.
- CaféHub trusts the tokeninfo response only over HTTPS and only after the local claim checks pass. The request uses a five-second timeout; non-200, malformed, error-bearing, or invalid-claim responses become `INVALID_ID_TOKEN`.
- The ID token is sent to tokeninfo in a URL query parameter. The full request URL can therefore contain the token and must never be logged, stored, or included in an error. Application diagnostics record only the response status or an error class.
- Password sign-in remains the always-available path. Google is an optional sign-in method because reachability depends on the user's network route.

## Rollback

Set `GOOGLE_ID_TOKEN_VERIFY_MODE=jwks` and restart the web app. This selects the retained signature-verifying JWKS implementation without a schema change or migration. The tokeninfo path remains the default when the setting is absent.
