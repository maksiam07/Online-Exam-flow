# ExamFlow — Online Examination & Quiz System

An online examination platform with server-side auto-grading, built as a university thesis
project. Teachers build question banks and schedule exams; students take them in a resilient,
timed interface; the server grades instantly and produces analytics.

> **Status:** Phase 7 of 8 complete — foundation, authentication, RBAC, question banks with
> CSV/Excel import/export, the exam builder, the exam-taking engine, auto-grading with results
> and a manual grading queue, and now analytics (score distribution, difficulty and
> discrimination per question, answer-choice and topic breakdowns), CSV/Excel/PDF exports,
> in-app and email notifications, a daily maintenance job and the admin area (users, subjects,
> classes, reports, audit log, settings), hardened in Phase 7 (security review, end-to-end and
> accessibility tests, database resilience). Deployment follows. See
> [`docs/PLAN.md`](docs/PLAN.md) for the roadmap.

## Tech stack

Next.js 16 (App Router, Cache Components) · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui ·
PostgreSQL on Neon · Prisma 7 · Auth.js v5 · Zod · React Hook Form · Resend · Vitest · Vercel.

## Quick start

Requirements: Node.js 22+ and a Postgres database (a free [Neon](https://neon.tech) project works).

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then fill in the values (see comments in the file)
npm run db:deploy           # apply migrations
npm run db:seed             # demo users, subjects, classes
npm run dev                 # http://localhost:3000
```

### Demo accounts

All use the password you set in `SEED_DEMO_PASSWORD`:

| Role    | Email                   |
| ------- | ----------------------- |
| Admin   | `admin@examflow.test`   |
| Teacher | `teacher@examflow.test` |
| Student | `student@examflow.test` |

With `EMAIL_PROVIDER=console`, every email (verification, password reset, invitations and
notifications, including their links) is printed in the terminal running `npm run dev`.

The daily maintenance job can be run by hand while the dev server is up:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/daily
```

## End-to-end tests

Playwright drives a real browser through the main journeys and runs axe accessibility checks.
They need a seeded development or test database (never production) and the app running:

```bash
npm run build && npm run test:e2e                          # starts the app on port 3100
E2E_BASE_URL=http://localhost:3000 npm run test:e2e         # or use a running dev server
```

Each run recreates its own data (an `e2e-student@examflow.test` account and an "E2E quiz"), so
the demo accounts are left alone. Browsers: `npx playwright install chromium`, or set
`PW_CHANNEL=chrome` (or `msedge`) to use one that is already installed.

## Scripts

| Script                 | What it does                                          |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Development server                                    |
| `npm run build`        | Production build                                      |
| `npm run vercel-build` | Build used by Vercel: generate client, migrate, build |
| `npm run check`        | Lint + typecheck + unit tests                         |
| `npm run lint`         | ESLint                                                |
| `npm run typecheck`    | Route type generation + `tsc --noEmit`                |
| `npm test`             | Vitest unit tests                                     |
| `npm run test:e2e`     | Playwright end-to-end and accessibility tests         |
| `npm run format`       | Prettier                                              |
| `npm run db:migrate`   | Create/apply a migration in development               |
| `npm run db:deploy`    | Apply pending migrations                              |
| `npm run db:seed`      | Seed demo data (idempotent)                           |

## Documentation

- [`docs/PLAN.md`](docs/PLAN.md) — approved plan: architecture, routes, RBAC, grading rules, assumptions
- [`docs/erd.mmd`](docs/erd.mmd) — entity-relationship diagram (Mermaid)
- [`docs/security.md`](docs/security.md) — threats, controls (OWASP Top 10), tests, accepted risks

Full setup, architecture and thesis notes arrive in Phase 8.
