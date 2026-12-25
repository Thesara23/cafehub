# CaféHub conventions

## Naming

- Use `PascalCase` for React components, Prisma models, and exported types.
- Use `camelCase` for functions, variables, properties, and Prisma fields.
- Use `kebab-case` for URL segments and migration names; migration names start with a UTC timestamp.
- Name API modules after the resource or operation they expose. Use role names as stored enum values, never as client-controlled authority.
- Use `*Service` for business rules and `*Repository` for persistence operations.

## Folders and ownership

- `src/app/**/route.ts`: HTTP parsing, response status/headers, and calling a service. Do not query Prisma or implement business decisions here.
- `src/lib/<domain>/service.ts`: validation that affects business behavior, authorization policy, and transactional use cases.
- `src/lib/<domain>/repository.ts`: Prisma reads/writes only. Keep HTTP and React dependencies out.
- `src/app/**/page.tsx` and UI components: presentation and browser interaction. They call the HTTP API for writes.
- `prisma/schema.prisma`, `prisma/migrations/`, and `prisma/fixtures.ts`: database shape, append-only migrations, and local/test fixture data.
- `mobile/`: Expo presentation and API client. It uses the same server endpoints as the web app.
- `docs/DECISIONS/`: accepted cross-cutting choices as numbered ADRs.

## Imports

- Use the `@/` alias for imports under `src/`.
- Keep imports flowing inward: route/UI -> service -> repository. Repositories must not import services or routes.
- Domain services may import domain types and repositories; avoid imports between unrelated feature domains.
- Use type-only imports when a runtime value is unnecessary.
- Never import Prisma into route handlers or client components.

## Security and data

- Derive the actor from a validated session. Ignore client-supplied roles, prices, totals, and café ownership.
- Route every protected café access through the central server authorization guard with the exact café ID.
- Keep password hashing and token hashing in `src/lib/identity/crypto.ts`; store only password hashes and SHA-256 token hashes.
- Store money as integer minor units and snapshot order details when creating an order.
- Add a new migration for schema changes. Do not edit an applied migration or use schema push for release checks.
- Run integration tests only through the guarded `test:integration` command against `cafehub_test`.

## Formatting and validation

- Keep TypeScript strict and handlers readable; split files approaching 400 lines by domain responsibility.
- Validate untrusted input at the HTTP boundary and enforce authorization again in transactional domain writes where revocation races matter.
- Tests use `.unit.test.ts` for isolated logic and `.integration.test.ts` or the explicit integration suite for PostgreSQL behavior.
