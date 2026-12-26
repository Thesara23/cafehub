# Google ID-token diagnostics and cleanup

## Current logging

The `[google-id-token]` validation-step diagnostics remain only inside `JwksVerifier`, as required for the rollback path. They do not run in tokeninfo mode. Tokeninfo logs only its HTTP status or an error class; it never logs the request URL, ID token, or response body. The callback returns fixed error codes rather than verifier URLs or provider response bodies.

## Removed from the shared verification path

The prior temporary code was inline in `src/lib/identity/google-oauth.ts::exchangeAndVerify`. Extracting verification removed these diagnostic call sites from that shared method. The JWKS-specific diagnostics listed below were moved into `JwksVerifier` and remain active only when JWKS mode is selected.

| Prior source line | Diagnostic | Disposition |
| --- | --- | --- |
| 64 | Google client ID presence and length | Removed from shared method; retained at the start of `JwksVerifier` |
| 85 | Local clock difference from `iat` | Removed from shared method; retained in `JwksVerifier` |
| 86 | Issuer expected/received values | Removed from shared method; retained in `JwksVerifier` |
| 89 | Audience length and match details | Removed from shared method; retained in `JwksVerifier` with sensitive values redacted |
| 95 | JWKS HTTP 200 result | Removed from shared method; retained in `JwksVerifier` |
| 98 | JWKS key count | Removed from shared method; retained in `JwksVerifier` |
| 108 | JWKS verification completion | Removed from shared method; retained in `JwksVerifier` |

The diagnostic helper and `invalidIdToken` wrapper remain in `src/lib/identity/google-oauth.ts` because the JWKS verifier still uses them. There are no tokeninfo claim-step diagnostics to remove: its only output is status or error class.
