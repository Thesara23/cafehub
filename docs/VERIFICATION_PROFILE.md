# Owner setup and profile verification

## Existing development owners

The seed in `prisma/fixtures.ts` creates these owner accounts and memberships in `cafehub_dev`:

| Email | Café |
| --- | --- |
| `owner@cafehub.test` | Roshan House |
| `sara@cafehub.test` | Blue Door Coffee |

No MANAGER memberships were found. Both seeded accounts have password hashes, and the application allows sign-in before email verification; both currently have unverified email status. Using either seeded account requires knowing the privately configured `CAFEHUB_SEED_PASSWORD`. No new development account was created while the owner chooses whether to reuse one or create another.

## Owner setup tool

`npm run db:create-owner` accepts `--email`, `--name`, and `--cafe` or asks for missing values. The password is entered at a hidden terminal prompt and is never accepted as a command-line argument. It uses the registration Argon2id password policy, marks a new user email verified, creates an OWNER membership, and always leaves the platform role as USER. Production mode is refused. `--add-membership` adds only an OWNER membership to an existing account and leaves its existing password and other user fields unchanged.

Run the interactive flow privately:

```powershell
npm run db:create-owner
```

The production refusal was smoke-checked through the npm command: it exited with `PRODUCTION` before requesting a password or connecting to a database.

Or provide the non-secret values and keep the password interactive:

```powershell
npm run db:create-owner -- --email owner@example.test --name "Café Owner" --cafe roshan-house
```

For an existing email, the explicit `--add-membership` option is required. The account must already exist, and the script does not prompt for or modify its password in that mode.

## Profile decision and behavior

The existing `/account` page is the home for password, two-factor, Google, export, and deletion controls. The new profile lives at `/profile`, with a signed-in navigation link, and its security links point to those existing account controls. The profile is available to every signed-in user and shows only the current user's data.

No project-level i18n package or locale dictionary was present. The page therefore includes a focused English/Persian selector, remembers that choice in browser storage, detects Persian browser language on first visit, and sets `lang` and `dir="rtl"` on the localized profile section. A shared application-wide i18n system remains a separate future decision.

The API uses a narrow repository projection and a profile service. GET returns the current user's display name, email, email verification state, platform role, and café memberships. PATCH accepts only a trimmed display name of 1–60 characters; all other fields are rejected.

## Tests

New integration cases in `src/lib/profile-owner.integration.test.ts`:

- Owner setup: creates a verified OWNER who can log in; refuses duplicate email; adds a second café membership without changing the password; refuses production mode; denies an owner's attempt to manage another café.
- Profile API: returns only the caller's profile; updates a valid display name; rejects an empty name, a name over 60 characters, an unknown field, email changes, and role changes; returns 401 when logged out; returns the exact two café memberships for a multi-café user.

The new file contributes 14 executed integration tests. Final integration result: **135 passed, 0 failed, 0 skipped**. Unit result: **28 passed**. An initial integration run exposed a repeated email in the parameterized rejection fixtures; the fixture was changed to use unique emails before the passing run.

## Gate

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed; `tsc --noEmit` exited 0. |
| `npm run lint` | Passed; `tsc --noEmit` exited 0. |
| `npm run build` | Passed; Next.js generated the `/profile` page and `/api/account/profile` route. |
| `npm run test` | 4 files passed; 28 tests passed. |
| `npm run test:integration` | 7 files passed; 135 tests passed; 0 skipped. The runner reset and used `cafehub_test`. |
| `npx --no-install prisma migrate status` | `cafehub_dev` up to date; 5 migrations found. |

No schema or migration changes were needed. No commit or push was made. The automated gate for the implementation passed; the manual development account selection/creation is still pending.

## Files changed

- `package.json` — add `db:create-owner`.
- `scripts/create-owner.ts` — add interactive, hidden-password development setup command.
- `scripts/create-owner-dev.mjs` — launch the setup through the existing Windows `tsx` compatibility preload.
- `src/lib/owner-provisioning.ts` — validate and create the user and OWNER membership, or add only a membership.
- `src/lib/profile/repository.ts` — read only profile and membership fields and update the display name.
- `src/lib/profile/service.ts` — map profile fields and enforce the display-name rule.
- `src/app/api/account/profile/route.ts` — authenticate, validate, and call the profile service.
- `src/app/profile/page.tsx` and `src/app/profile/profile-client.tsx` — add the bilingual profile page with load, empty, error, and save states.
- `src/app/layout.tsx` and `src/app/mobile-nav.tsx` — link signed-in users to Profile.
- `src/app/account/password-change.tsx` and `src/app/account/identity-extras.tsx` — add stable targets for the profile's security links.
- `src/app/styles.css` — add responsive profile and RTL-friendly layout styles.
- `src/lib/profile-owner.integration.test.ts` — add owner setup and profile API integration coverage.
- `docs/PROGRESS.md` — record the Phase 3 preparation item as in progress.
- `docs/VERIFICATION_PROFILE.md` — record findings, behavior, test results, and gate evidence.
