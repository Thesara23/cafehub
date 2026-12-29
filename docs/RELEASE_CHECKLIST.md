# Release checklist

## Environment variable names

- Production app/database: `DATABASE_URL`, `CAFEHUB_BASE_URL`, `CAFEHUB_IDENTITY_ENCRYPTION_KEY`.
- Storage: `STORAGE_PROVIDER`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- Optional Google sign-in: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_ID_TOKEN_VERIFY_MODE`.
- Payment integration: `PAYMENT_PROVIDER` (no production payment adapter is implemented yet).
- Local testing only: `TEST_DATABASE_URL`, `CAFEHUB_SEED_PASSWORD`, `EMAIL_SENDER_MODE`.
- Cash-at-counter currently uses the café's existing `pickupEnabled` flag; there is no separate cash toggle.
- Cash-at-counter orders start `ACCEPTED` and unpaid; only an OWNER marks payment paid before handoff completion.
- Receipt lists and individual receipt access: OWNER and MANAGER for assigned cafés; customers for their own receipts; KITCHEN and WAITER denied. The café receipt-list route must be implemented before this checklist can pass.

## Owner actions before production

- Choose and integrate an online payment provider; verify settlement, webhook, refund and reconciliation behavior.
- Configure production S3-compatible storage and private credentials.
- Select and configure a real production email sender.
- Publish legal, privacy, terms and account-deletion pages after review.
- Review assistant-written Persian strings with a fluent reviewer.
- Choose hosting, configure HTTPS, secrets and backups, and provision the production PostgreSQL database.
- Create Apple and Google mobile store developer accounts; configure signing and device-tested builds.
- Manually verify security headers in supported browsers, including Google sign-in and avatar loading.

## Production command sequence

1. Set production environment variables in the hosting secret manager; never put secret values in source control.
2. Install the locked dependencies with `npm ci`.
3. Apply reviewed schema changes with `npx prisma migrate deploy`.
4. Build with `npm run build`.
5. Start with `npm run start`; startup guards must pass before requests are served.
6. Do not run `npm run db:seed` in production.
7. Smoke-check login, café discovery, cash-at-counter checkout, kitchen preparation, owner rejection/settlement/handoff, owner completed-order receipts, and manager receipt list/detail access. Confirm kitchen cannot reject, settle, or view receipts.
