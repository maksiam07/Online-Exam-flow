# ExamFlow — Online Examination & Quiz System

An online examination platform with server-side auto-grading, built as a university thesis
project. Teachers build question banks and schedule exams; students take them in a resilient,
timed interface; the server grades instantly and produces analytics.

> **Status:** Phase 5 of 8 complete — foundation, authentication, RBAC, question banks with
> CSV/Excel import/export, the exam builder (fixed questions, random rules, scheduling,
> publishing, assignment to classes), the exam-taking engine (per-attempt shuffling,
> server-synced timer, autosave with offline queue, resume, auto-submit, integrity events) and
> grading (auto-grading with partial credit and negative marking, results with release rules,
> teacher review, manual grading queue). Analytics, exports and email arrive in Phase 6. See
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

With `EMAIL_PROVIDER=console`, verification and password-reset emails (including their links)
are printed in the terminal running `npm run dev`.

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
| `npm run format`       | Prettier                                              |
| `npm run db:migrate`   | Create/apply a migration in development               |
| `npm run db:deploy`    | Apply pending migrations                              |
| `npm run db:seed`      | Seed demo data (idempotent)                           |

## Documentation

- [`docs/PLAN.md`](docs/PLAN.md) — approved plan: architecture, routes, RBAC, grading rules, assumptions
- [`docs/erd.mmd`](docs/erd.mmd) — entity-relationship diagram (Mermaid)

Full setup, architecture and thesis notes arrive in Phase 8.
