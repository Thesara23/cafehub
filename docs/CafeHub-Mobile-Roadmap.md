# CaféHub roadmap to a professional web and mobile release

## Starting point

The Next.js web app and Expo mobile client share a Prisma and PostgreSQL backend. The web production build passed. The mobile code passed a syntax check, and there is no recorded native build or device test. The last database migration check ended with a Prisma schema engine error, so the state of the intended development database still needs confirmation. Local Git shows `main` and its cached `origin/main` at `bae0b1b`.

The web app already has owner and admin screens. Mobile has public discovery and menus, customer sign-in, pickup checkout, and order tracking. Mobile owner and admin workflows still need to be built. The existing Prisma seed defines customer, admin, and owner identities. Their records and grants have yet to be verified in the target database.

“Phone `.exe`” means an installable phone app in this plan. Android uses APK/AAB packages. iOS uses TestFlight or an authorized IPA distribution. A Windows `.exe` is a separate desktop target and is not included in this mobile release.

## Release path

```mermaid
flowchart TD
    A["Current web pilot and Expo source"] --> B["Harden repository and reproduce both builds"]
    B --> C["Seed demo identities and verify server permissions"]
    C --> D["Complete guest, owner, and admin flows on mobile"]
    D --> E["Deploy a staging API with HTTPS"]
    E --> F["Build a signed Android APK and an iOS beta"]
    F --> G["Install and verify on real devices"]
    G --> H["Prepare public store releases if requested"]
```

| Phase | Deliverable | Exit check |
| --- | --- | --- |
| 1. Professional baseline | Confirm the repository state, document setup and release targets, remove committed development secrets, add the mobile lockfile, and configure GitHub Actions for lint, tests, and builds. Repair PostgreSQL access. Use a disposable database for migration and test runs. | A clean checkout installs from lockfiles. CI checks the web and mobile projects. Prisma can migrate an empty development database. No real credentials are committed. |
| 2. Seed and enforce access | Reuse the three demo identities below. Check every protected read and write against the user's active café membership or explicit platform grant. Resolve the master prompt's permission gaps, especially kitchen settlement and owner café isolation. | The seed can run twice without duplicating accounts or overwriting operator edits. Positive and denied actions pass on both web and mobile API paths. |
| 3. Complete the mobile pilot | Use the Figma design for guest browsing and sign-in, the owner dashboard and pickup handoff, and the admin café verification queue. Add matching web controls where the current workflow is incomplete. | Each role can complete its pilot workflow from the mobile app. Signed-out and expired sessions land in the right state. |
| 4. Set up staging | Deploy the shared API over HTTPS and connect it to staging PostgreSQL. Provide staging demo logins through the controlled seed process. | A physical phone can reach the API away from the developer's Wi-Fi. Demo credentials and records stay in development and staging. |
| 5. Distribute and verify | Produce a signed Android APK for direct install, an Android AAB for Play, and an iOS TestFlight build. Use iOS ad hoc distribution if that is the chosen route. | Record the build and commit IDs. Install on an Android phone and iPhone, then demonstrate the role workflows and pickup flow against staging. |
| 6. Prepare public distribution | Package Google Play and App Store releases when requested. Confirm ownership of identifiers and signing credentials, then prepare store listings and reviewer access. | Keep device verification, store submission, and store approval as separate milestones. |

Android internal distribution can provide a directly installable APK. An iOS ad hoc build is restricted to devices covered by its provisioning profile. TestFlight uses App Store Connect and requires access to an Apple Developer team. [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/) · [Expo iOS submission](https://docs.expo.dev/submit/ios/)

## Three demo sign-ins

| Demo login | Expected access |
| --- | --- |
| `customer@cafehub.test` | Guest/customer journey. Browse as a signed-out guest first. After sign-in, place and track personal pickup orders and cancel an eligible pending order. No café membership or platform grant. |
| `owner@cafehub.test` | Owner of Roshan House only. Edit its café and menu, manage permitted staff roles, operate its pickup orders, record settlement, and complete eligible handoff. |
| `admin@cafehub.test` | Explicit platform café verification and suspension permissions, with audit records. Private order and customer records require a separate, audited support permission. |

The master's guest role means a signed-out visitor. The proposal uses the existing customer login as the third database example to demonstrate what changes after sign-in. Keep the existing extra fixtures for testing owner isolation and kitchen access. Configure demo passwords through the environment and share them privately with testers.

## Decisions at release time

- Start with an internal Android and iOS beta. Public store release can follow.
- Choose who owns the Expo project, the Apple Developer team, and the Android signing credentials before creating signed builds.
- Confirm the staging backend address and who can receive beta access before distributing builds.
- Keep reviews, social, reservations, dine-in, delivery, and online payments in the product backlog until their workflows and dependencies are ready.
