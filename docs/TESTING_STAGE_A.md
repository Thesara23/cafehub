# Stage A test database

Never point integration tests at a persistent application database. The integration runner requires `TEST_DATABASE_URL` and only permits loopback databases named exactly `cafehub_test` or beginning with `cafehub_test_`. It replaces `DATABASE_URL` with `TEST_DATABASE_URL` before reset, migration and tests. The Vitest integration config independently refuses missing or non-test database targets.

## Create a local development database

From the project root in PowerShell, create a database using a PostgreSQL role you control. `createdb` prompts for authentication when needed; do not put a password in the command or shell history.

~~~powershell
$pg = 'C:\Program Files\PostgreSQL\16\bin'
$role = Read-Host 'Local PostgreSQL role'
& "$pg\createdb.exe" -h 127.0.0.1 -p 5432 -U $role cafehub_dev
~~~

For this Windows setup, the owner-created role is `cafehub_dev_user` and the databases are `cafehub_dev` and `cafehub_test`. In the ignored local `.env`, set `DATABASE_URL` to `cafehub_dev`, set `TEST_DATABASE_URL` separately to `cafehub_test`, and choose `CAFEHUB_SEED_PASSWORD` for the seeded fixture accounts. Keep the password in `.env`; do not put it in PowerShell history or chat. Then apply the schema and development fixtures:

When documenting these settings, use placeholders such as `<LOCAL_DB_PASSWORD>` and `<LOCAL_SEED_PASSWORD>` only. Replace them privately in the ignored `.env`; do not paste actual values into documentation or chat.

~~~powershell
npm.cmd run db:migrate
npm.cmd run db:seed
~~~

A fresh database receives the single baseline migration. Check it with `npx prisma migrate status`.

## Run migration-based integration tests

Create a separate disposable database named `cafehub_test` using the same `createdb` command. Put its local URL in `TEST_DATABASE_URL` in the ignored `.env`, then run:

~~~powershell
npm.cmd run test:integration
~~~

This command resets only the guarded test database, applies migrations and runs the suite. Drop the test database after testing with `dropdb`; never substitute `cafehub_dev` or another persistent database. The optional `--schema-only` mode does not verify migrations.

Set CAFEHUB_TRUST_PROXY=true only when a trusted edge strips and overwrites incoming forwarding headers. Otherwise authentication attempts share a conservative network bucket. PostgreSQL rate-limit rows should be expired by a maintenance job in a later scoped change.

No test credentials or signing values are persisted in reports. Scripts generate them only in process memory.

## Phase 2A identity checks

The identity integration suite runs only after the guarded runner has reset `cafehub_test` and applied every migration. It covers registration and generic duplicate responses, Argon2id and legacy bcrypt upgrade, generic/timing-equal login, cookie/bearer revocation, rate limits, single-use reset and verification expiry/invalidation, password-change revocation, café isolation, and the OWNER/MANAGER/KITCHEN/WAITER/USER/ADMIN policy matrix.

~~~powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:integration
~~~

`npm.cmd run test:integration` is destructive to `cafehub_test` only. Never invoke it while `DATABASE_URL` and `TEST_DATABASE_URL` point to the same database. The development seed command is `npm.cmd run db:seed`; it creates new fixtures in one transaction. Existing users and cafés are left untouched. Seed membership is created only for new fixture users and cafés. The seed logic is covered by the isolated integration suite.

Development identity emails are written to the server console with the token replaced by `[REDACTED:<last-six>]`. The link cannot be used from that redacted log; a configured production sender is required before production startup. No real email provider is configured in this phase.


## Pre-commit checklist

Run these commands from the application repository root in order. Keep private connection settings in ignored .env. The migration status uses cafehub_dev; the guarded integration runner resets only cafehub_test.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run test
npx.cmd prisma migrate status
npm.cmd run test:integration
```

Expected: typecheck/lint/build succeed, 14 unit tests pass, development migrations are up to date, and 47 integration tests pass with zero failures or skips. Review git status and ignored files before staging; see CONFIG_CLEANUP.md for the candidate inventory. No commit is made by this checklist.
