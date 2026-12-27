# ADR-0011: Private profile photos

## Status

Accepted for the profile-photo release.

## Decision

- Accept JPEG, PNG, and WebP based on file signatures. Reject mismatched or unsupported content, files larger than 2 MB, and images with either dimension above 4096 pixels.
- Re-encode accepted images with sharp. The output does not preserve metadata, which strips EXIF data.
- Keep one `Avatar` row per user. Replacing a photo writes a random storage key, updates the row, and removes the previous file. The original filename is never stored.
- Keep photo bytes outside PostgreSQL behind a `StorageAdapter`. Development uses `LocalStorage` under `uploads/avatars/`; production requires `S3Storage` and rejects local storage. S3 uses the S3-compatible HTTPS API selected by `STORAGE_PROVIDER=s3`.
- Serve photos only to their signed-in, approved owner at `/api/users/[id]/avatar`, with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- Limit each user to ten upload attempts in an hour. Account deletion removes the avatar row in its existing transaction and then removes the associated file.

## Consequences

S3 settings are supplied privately through `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`. The client signs path-style requests with Signature Version 4 and does not log request URLs or credentials. Database changes and object-storage changes cannot share one atomic transaction; if cleanup fails after a database update, the request reports failure and may leave an unreferenced private object for later cleanup.
