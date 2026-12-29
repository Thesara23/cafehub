# Run CaféHub with Docker

Run these PowerShell commands from the repository root with Docker Desktop running. Run the first command once to create an ignored configuration file. Keep this file when restarting the stack. The database password uses hex characters so it can be used in a PostgreSQL connection URL without escaping.

```powershell
if (-not (Test-Path -LiteralPath '.env.docker')) {
    node -e "const c=require('node:crypto'); const f=require('node:fs'); f.writeFileSync('.env.docker', ['CAFEHUB_DB_PASSWORD='+c.randomBytes(24).toString('hex'), 'CAFEHUB_IDENTITY_ENCRYPTION_KEY='+c.randomBytes(32).toString('base64'), 'CAFEHUB_SEED_PASSWORD='+c.randomBytes(18).toString('hex')].join(String.fromCharCode(10))+String.fromCharCode(10), {flag:'wx'})"
}
docker compose --env-file .env.docker config --quiet
docker compose --env-file .env.docker up --build -d
docker compose --env-file .env.docker ps -a
docker compose --env-file .env.docker run --rm seed
```

Open [CaféHub](http://localhost:3000). For demo logins, see [README](../README.md) and read the seed password privately from `.env.docker`. The app uses a separate PostgreSQL container with no host database port. Startup applies migrations before starting the web server. The optional seed creates demo records in that container. Existing demo records retain their access and settings when reseeded. The seed web customer accounts support checkout. Platform permissions are managed separately from the seeded platform role.

Use `docker compose --env-file .env.docker logs web migrate` to check startup. Run `docker compose --env-file .env.docker down` to stop the stack and keep PostgreSQL, avatar, and development mail data in Docker volumes. Rerun `up --build -d` after source changes. The Expo project runs separately.

## Production image

```powershell
docker build --target production -t cafehub:production .
```

Keep runtime secrets outside the image and inject them through the hosting platform. Run `npm run db:migrate` as a separate deployment step before starting the app. Follow the [release checklist](RELEASE_CHECKLIST.md). Production startup currently requires an implemented email provider and configured S3-compatible storage, along with the required secrets. The local Compose configuration is intended for development.
