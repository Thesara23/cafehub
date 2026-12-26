# Phase 2A defect verification

## Before changes: live HTTP port 3000

Existing Next.js development server reported repository source path and port 3000. No request password, cookie, session or reset token is recorded. Response headers below omit Set-Cookie.

```json
[
  {
    "label": "Registration original",
    "status": 202,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:43 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"message\":\"If registration can be completed, check your email for next steps.\"}",
    "durationMs": 453
  },
  {
    "label": "Registration case variant",
    "status": 202,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:43 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"message\":\"If registration can be completed, check your email for next steps.\"}",
    "durationMs": 214
  },
  {
    "label": "Failed login 1",
    "status": 401,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate.\"}",
    "durationMs": 222
  },
  {
    "label": "Failed login 2",
    "status": 401,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate.\"}",
    "durationMs": 197
  },
  {
    "label": "Failed login 3",
    "status": 401,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate.\"}",
    "durationMs": 197
  },
  {
    "label": "Failed login 4",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 14
  },
  {
    "label": "Failed login 5",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 15
  },
  {
    "label": "Failed login 6",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 18
  },
  {
    "label": "Failed login 7",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 16
  },
  {
    "label": "Failed login 8",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 18
  },
  {
    "label": "Failed login 9",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 15
  },
  {
    "label": "Failed login 10",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 16
  },
  {
    "label": "Failed login 11",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 15
  },
  {
    "label": "Failed login 12",
    "status": 429,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 16
  },
  {
    "label": "Reset real email",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"message\":\"If an account exists for that email, password reset instructions will be sent.\"}",
    "durationMs": 20
  },
  {
    "label": "Reset missing email",
    "status": 202,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:09:44 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"message\":\"If an account exists for that email, password reset instructions will be sent.\"}",
    "durationMs": 244
  }
]
```

Case-insensitive matching database account count: 1


## After changes: live HTTP and curl cookie replay

Raw response data follows; credentials and request secrets are omitted. Cookie jars were kept under ignored work/, replayed with curl, and removed after verification. A fresh fixture reset token was hashed into PostgreSQL and submitted only in memory through curl stdin; the development sender intentionally cannot expose usable reset links.

```json
[
  {
    "label": "Registration original after fix",
    "status": 202,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:54 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"message\":\"If registration can be completed, check your email for next steps.\"}",
    "durationMs": 953
  },
  {
    "label": "Registration case variant after fix",
    "status": 409,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:54 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to create an account with those details. Try signing in or resetting your password.\"}",
    "durationMs": 236
  },
  {
    "label": "Failed login 1 after fix",
    "status": 401,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate.\"}",
    "durationMs": 532
  },
  {
    "label": "Failed login 2 after fix",
    "status": 401,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate.\"}",
    "durationMs": 221
  },
  {
    "label": "Failed login 3 after fix",
    "status": 401,
    "headers": {
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate.\"}",
    "durationMs": 209
  },
  {
    "label": "Failed login 4 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 18
  },
  {
    "label": "Failed login 5 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 21
  },
  {
    "label": "Failed login 6 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 18
  },
  {
    "label": "Failed login 7 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 24
  },
  {
    "label": "Failed login 8 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 24
  },
  {
    "label": "Failed login 9 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 24
  },
  {
    "label": "Failed login 10 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 20
  },
  {
    "label": "Failed login 11 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 15
  },
  {
    "label": "Failed login 12 after fix",
    "status": 429,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:55 GMT",
      "keep-alive": "timeout=5",
      "retry-after": "65",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"error\":\"Unable to authenticate. Try again later.\"}",
    "durationMs": 18
  },
  {
    "label": "Reset real, throttled account after fix",
    "status": 200,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:56 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"message\":\"If an account exists for that email, password reset instructions will be sent.\"}",
    "durationMs": 339
  },
  {
    "label": "Reset missing after fix",
    "status": 200,
    "headers": {
      "cache-control": "no-store",
      "connection": "keep-alive",
      "content-encoding": "gzip",
      "content-type": "application/json",
      "date": "Sat, 26 Dec 2026 00:13:56 GMT",
      "keep-alive": "timeout=5",
      "transfer-encoding": "chunked",
      "vary": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"
    },
    "body": "{\"message\":\"If an account exists for that email, password reset instructions will be sent.\"}",
    "durationMs": 208
  },
  {
    "label": "Cookie login before logout",
    "status": 200,
    "body": "{\"id\":\"cmy3o2iud0000v1twjdukey3j\",\"name\":\"HTTP Session Regression\"}"
  },
  {
    "label": "Protected route with current cookie",
    "status": 200,
    "body": "[]"
  },
  {
    "label": "Logout",
    "status": 200,
    "body": "{\"ok\":true}"
  },
  {
    "label": "Replay cookie saved before logout",
    "status": 401,
    "body": "{\"error\":\"Sign in required.\"}"
  },
  {
    "label": "Cookie login before reset",
    "status": 200,
    "body": "{\"id\":\"cmy3o2iud0000v1twjdukey3j\",\"name\":\"HTTP Session Regression\"}"
  },
  {
    "label": "Reset confirm using in-memory fixture token",
    "status": 200,
    "body": "{\"message\":\"Password updated. Sign in with your new password.\"}"
  },
  {
    "label": "Replay cookie saved before reset",
    "status": 401,
    "body": "{\"error\":\"Sign in required.\"}"
  }
]
```


## Diagnosis and approved response changes

- Registration: src/lib/identity/service.ts previously caught P2002 and returned without an error; src/app/api/auth/register/route.ts then returned the generic 202. Lowercase normalization was already present at the service boundary (line 32), so live case-variant requests created only one account. prisma/schema.prisma:61 had a case-sensitive unique index, leaving direct writes unprotected. New migration 20261226030000_identity_email_uniqueness normalizes existing values after a collision check and adds User_email_lower_key. It applied successfully to cafehub_dev; it does not merge or delete accounts.
- Login: src/app/api/auth/login/route.ts:12 already calls limitAuth. src/lib/auth-request.ts:24-35 increments separate SHA-256-keyed PostgreSQL normalized account and network buckets atomically. Threshold is five account attempts per 15-minute window; registration and reset share it. The two registrations consumed attempts one and two, so live failed-login request four correctly returned 429. No server rate-limit gap was reproduced. Direct development uses the conservative untrusted-direct network bucket; only a configured sanitizing proxy supplies a trusted forwarded IP.
- Recovery: the old reset catch block returned the throttle's 429 while successful requests returned 202. The old forgot-password response.ok branch chose notice vs notice error. This leaked account activity/state through status, color and a fast throttled response. The new route returns the same 200 body and headers even when throttled; throttled requests still run comparable Argon2id work but do not issue tokens or send email. The page uses a single notice neutral component.
- The owner explicitly approved registration 409 and changing only existing assertions that conflict with it, and reset 200 (including the old expected reset throttle 429). All 43 prior integration cases remain; added cases are reported separately. See ADR-0003 for the deliberate registration enumeration tradeoff.

## UI verification boundary

The browser automation tool failed to initialize with a kernel-assets path error. No interactive browser outcome is claimed. Live HTTP exercised the same URLs as the forms; unit tests exercise the rendered neutral recovery notice and login Retry-After message. Existing registration UI already displays server error text for non-2xx responses, so the new duplicate error reaches its role=alert notice.


## Final gate (executed in order)

| Step | Exact summary |
| --- | --- |
| npm run typecheck | tsc --noEmit; exit 0 |
| npm run lint | tsc --noEmit; exit 0 |
| npm run build | Generated Prisma Client v6.19.3; compiled successfully; generated 25/25 pages; exit 0 |
| npm run test | Test Files 3 passed (3); Tests 14 passed (14); 0 failed, 0 skipped |
| npm run test:integration | Applied 3 migrations to fresh cafehub_test; Test Files 4 passed (4); Tests 47 passed (47); 0 failed, 0 skipped |
| prisma migrate status | cafehub_dev; 3 migrations found; Database schema is up to date; exit 0 |

All 43 prior integration cases remain. Only owner-approved conflicting registration/reset status and response assertions changed. Four route/database regressions were added in src/lib/identity-fix.integration.test.ts and two presentation regressions in src/lib/identity-fix.unit.test.ts. No other old assertions were changed.

The first build attempt encountered a Windows EPERM error replacing the loaded Prisma engine DLL while the verification development server was running. That attempt stopped before later gate commands. After stopping the server, all six commands above were rerun in order and passed.

Live session evidence: login 200; authenticated order read 200; logout 200; replay of the saved old cookie 401. Second login 200; reset confirmation 200; replay of the saved pre-reset cookie 401. No session token, password, cookie, hash, connection string, or raw reset token is included in this report.

Gate: PASSED for automated checks and live HTTP/curl. Interactive visual browser verification remains unavailable because the browser tool could not initialize. ISS-059, ISS-060 and ISS-061 are VERIFIED by the recorded evidence. No commit/push or Phase 2B work was performed.
