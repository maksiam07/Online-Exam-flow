# ExamFlow — Online Examination & Quiz System

An online examination platform with server-side auto-grading, built as a university thesis
project. Teachers build question banks and schedule exams; students take them in a resilient,
timed interface; the server grades instantly and produces analytics.

> **Status:** all 8 phases complete and deployed at
> <https://examflow-mocha-gamma.vercel.app> (Vercel and Neon, Singapore). Features: accounts with
> email verification and three roles; question banks with CSV/Excel import and export; an exam
> builder with fixed questions, random rules, scheduling and assignment; a resilient exam runner
> (per-attempt shuffling, server-synced timer, autosave, resume, auto-submit, integrity events);
> auto-grading with partial credit and negative marking plus manual essay grading; results with
> release rules; analytics (score distribution, difficulty and discrimination per question);
> CSV/Excel/PDF exports; notifications; a daily maintenance job; and an admin area (users,
> subjects, classes, reports, audit log, settings). See [`docs/PLAN.md`](docs/PLAN.md).

## Tech stack

Next.js 16 (App Router, Cache Components) · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui ·
PostgreSQL on Neon · Prisma 7 · Auth.js v5 · Zod · React Hook Form · Nodemailer (Gmail) / Resend ·
Vitest · Vercel.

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
notifications, including their links) is printed in the terminal running `npm run dev`. With
`EMAIL_PROVIDER=smtp` and a Gmail App Password they are really sent (see `docs/deployment.md`).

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
- [`docs/deployment.md`](docs/deployment.md) — production setup, environment variables, operations, enabling email
- [`docs/thesis-notes.md`](docs/thesis-notes.md) — architecture, key mechanisms, testing and evaluation, limitations
