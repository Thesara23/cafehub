# CaféHub master prompt for the next build

/build

Continue the existing CaféHub project from its current working tree. Deliver a professional responsive web app and installable Android and iOS apps backed by the same API and PostgreSQL database. Phone installs use APK/AAB for Android and TestFlight or authorized IPA distribution for iOS; do not describe them as `.exe` files. A Windows desktop `.exe` is a separate target and is outside this release. Use the existing `CAFEHUB-MASTER-PROMPT.md` as the source of truth for permissions, order rules, and the product backlog. Use `CafeHub-Mobile-Roadmap.md` for the release gates. Read `AGENTS.md`, `CAFEHUB-STATUS.md`, `prisma/schema.prisma`, `prisma/seed.ts`, and `mobile/README.md` before editing. Inspect the worktree and preserve user changes.

## 1. Establish a repeatable baseline

- Record the current commit and compare it with the GitHub branch when access is available. Preserve the existing Next.js, Prisma, PostgreSQL, and Expo architecture.
- Keep the private `Thesara23/cafehub` repository current. Add a GitHub Actions workflow for reproducible install, lint, test, and builds. Keep `.env`, signing credentials, demo passwords, and production data out of GitHub.
- Restore the development PostgreSQL connection. Inspect the actual error, verify the database target without exposing the URL, and apply migrations to a fresh development database. Preserve existing records and use forward migrations to evolve the schema.
- Resolve Expo dependencies and commit the mobile lockfile. Verify the web build and both mobile bundles. Record the commands, results, and environment blockers.

## 2. Add and verify the demo accounts

- Use the existing `customer@cafehub.test`, `owner@cafehub.test`, and `admin@cafehub.test` identities. Update or create them through the Prisma development seed. Associate the owner with Roshan House only. Give the admin only the explicit platform café grants needed for verification and suspension. Give the customer no staff or platform grants.
- Treat a guest as signed out. The customer login demonstrates the guest-to-customer workflow and enables only personal account, cart, and order actions. Preserve separate kitchen and second-café fixtures for permission testing.
- Supply passwords through environment configuration and hash them. Make the seed repeatable without resetting existing café or menu edits. Run it against the confirmed development or staging database. Verify the three identities and their grants in PostgreSQL and through real sign-in. Keep demo accounts out of production.

## 3. Align permissions and complete mobile workflows

- Check permissions on the server for every protected list, detail, and mutation. Resolve the resource's café on the server. Apply current grants and memberships, deny access by default, and use the same rules for web cookie sessions and mobile bearer sessions. Drive the client navigation from server-provided capabilities.
- Guests can search and browse public cafés and menus, view directions, register, and sign in. Registered customers can place, track, and cancel eligible pending pickup orders they own.
- Owners can manage assigned café drafts and menus, submit for verification, publish eligible listings, manage permitted kitchen memberships, and handle pickup operations for assigned cafés. Keep verification, publication, and pickup acceptance separate. Preserve the existing order state machine, snapshots, server prices, and idempotency. Require recorded settlement before completing handoff. Keep kitchen permissions limited to preparation.
- Admins can verify, reject, or suspend cafés within their explicit grants. Record the actor, action, café, time, and reason where required. Suspension hides the café and blocks new checkout while authorized users retain access to existing orders. Private data requires its own audited support grant.
- Implement these workflows on mobile with usable loading, empty, retry, and access-denied states. Adapt the [Figma Make mobile design](https://www.figma.com/make/bn6F3BEfwo59VR9n6iik15/Mobile-app?p=f&t=GBCmLxZcDUmItOQ8-0) to native controls and keep web and mobile visually consistent. Use the master brief's roadmap for future modules.

## 4. Verify the release and distribute it

- Add repeatable permission checks for public-only guest access, customer order ownership, owner café isolation, revoked memberships, kitchen settlement denial, admin limits, and café suspension. Verify the full pickup workflow including duplicate checkout and settlement before handoff.
- Prepare an HTTPS staging backend and a staging database with the approved demo fixtures. Configure Expo build profiles and verify app identifiers, signing ownership, icons, versions, and the staging API URL. Use EAS Build or an equivalent signed build pipeline.
- Deliver a signed Android APK and an iOS TestFlight beta or an authorized iOS internal build. Install both on real devices. Record platform/device versions, build IDs, commit, test outcomes, and any external dependency blocking distribution. Store release preparation follows the internal beta.
- Ask for input only when account ownership, hosting, signing, or physical-device access requires the project owner. Continue all independent work while those dependencies are resolved. Report the GitHub branch or PR, changed files, database verification, install links, and actual test results. Mark each unresolved release gate clearly.
