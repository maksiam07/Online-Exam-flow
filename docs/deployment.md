# Deploying and running ExamFlow

## Production setup

| Piece         | Choice                                                                    |
| ------------- | ------------------------------------------------------------------------- |
| Hosting       | Vercel (Hobby), serverless functions in `sin1` (Singapore), `vercel.json` |
| Database      | Neon project `examflow-prod`, region `aws-ap-southeast-1` (Singapore)     |
| Email         | `EMAIL_PROVIDER=console` (emails are written to the Vercel logs)          |
| Scheduled job | Vercel Cron, daily at 01:00 UTC → `/api/cron/daily`                       |
| Source        | Private GitHub repository; CI on every push (`.github/workflows/ci.yml`)  |

The functions run in the same region as the database: every page makes several database
round trips, and each one costs about 1–2 ms in-region instead of 150–200 ms across regions.

## Environment variables

| Name                    | Needed     | What it is                                                                      |
| ----------------------- | ---------- | ------------------------------------------------------------------------------- |
| `DATABASE_URL`          | yes        | Neon **pooled** connection string (host contains `-pooler`), used by the app    |
| `DATABASE_URL_UNPOOLED` | yes        | Neon direct connection string, used by `prisma migrate deploy` during the build |
| `AUTH_SECRET`           | yes        | 32+ random bytes; signs session cookies. Changing it signs everyone out         |
| `CRON_SECRET`           | yes        | Random string; Vercel Cron sends it as `Authorization: Bearer …`                |
| `EMAIL_PROVIDER`        | yes        | `console` now; `resend` once a domain is verified                               |
| `EMAIL_FROM`            | for Resend | e.g. `ExamFlow <no-reply@your-domain.com>` (must be on the verified domain)     |
| `RESEND_API_KEY`        | for Resend | API key from resend.com                                                         |
| `APP_URL`               | no         | Public URL for links in emails; defaults to the Vercel production domain        |
| `AUTH_TRUST_HOST`       | no         | `true`; Vercel is detected automatically                                        |
| `SEED_DEMO_PASSWORD`    | seed only  | Password of the demo accounts; only needed where `npm run db:seed` runs         |

Secrets are set with the Vercel CLI or dashboard and never committed (`.env*` is git-ignored
except `.env.example`).

## How a deployment works

1. `vercel deploy --prod` (or a push, once the GitHub repository is connected in Vercel).
2. Vercel runs `npm run vercel-build`: `prisma generate` → `prisma migrate deploy` (applies new
   migrations to the production database) → `next build`. A failed migration stops the deploy,
   so the live site keeps running the previous version.
3. The new version goes live atomically; earlier deployments stay available for instant rollback
   (Vercel dashboard → Deployments → Promote).

First-time setup (done in Phase 8):

```bash
npx vercel login                      # the owner signs in
npx vercel link                       # creates/links the project
npx vercel env add DATABASE_URL production   # …and the other variables above
npx vercel deploy --prod
# seed demo data once, from a developer machine, against the direct connection string:
DATABASE_URL_UNPOOLED="<direct url>" DATABASE_URL="<pooled url>" npm run db:seed
```

On Windows PowerShell with script execution disabled, use `npx.cmd` instead of `npx`.

## Operating it

- **Health:** `GET /api/health` returns `{"status":"ok","database":"ok"}` (503 if the database
  is unreachable). Suitable for an uptime monitor.
- **Logs:** Vercel dashboard → Project → Logs (emails appear here while `EMAIL_PROVIDER=console`).
- **Daily job:** Vercel dashboard → Settings → Cron Jobs (run it by hand there, or
  `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/daily`). Every run is
  also recorded in the audit log as `system.cron`.
- **Backups:** Neon keeps a 6-hour point-in-time restore window on the free plan (Neon console →
  Branches → Restore). For an exam period, take a manual branch snapshot first.
- **Admin password:** the demo admin uses `SEED_DEMO_PASSWORD`. Before sharing the site widely,
  sign in as admin and change it under Profile, or create a personal admin account and suspend
  the demo one.

## Turning on real email (when a domain is available)

1. Create a Resend account, add the domain and the DNS records it shows (SPF, DKIM), and wait for
   "Verified".
2. Create an API key with sending access.
3. In Vercel set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` (an address on the domain)
   and redeploy.
4. Sign in as admin → Settings: turn student self-registration back on if wanted, and make sure
   "Send notification emails" is on.
5. Test with "Forgot password" on a real address. Addresses on reserved domains such as
   `*.test` (the demo accounts) are never emailed.

## End-to-end tests in CI (optional)

Create a Neon branch of the development project for tests, then in GitHub → Settings:

- Variables: `E2E_ENABLED=true`
- Secrets: `E2E_DATABASE_URL`, `E2E_DATABASE_URL_UNPOOLED` (the branch's pooled and direct URLs),
  `E2E_AUTH_SECRET`, `E2E_CRON_SECRET` (any random strings), `E2E_SEED_DEMO_PASSWORD`.

The `e2e` job then migrates and seeds that branch, builds the app and runs Playwright with axe.
Never point it at the production database.
