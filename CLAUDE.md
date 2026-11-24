@AGENTS.md

# ExamFlow — working agreement

University thesis project: Online Examination & Quiz System with Auto-Grading.
The approved plan (scope, ERD, routes, grading rules, assumptions) is in `docs/PLAN.md`;
the ERD source is `docs/erd.mmd`.

## Workflow (from the project owner — follow strictly)

- Work in phases (see `docs/PLAN.md`). **Stop for the owner's approval at the end of every phase.**
- Each phase lives on its own branch `phase-N-<name>` and is merged into `main` only after approval.
- Before ending a phase: `npm run format`, `npm run lint`, `npm run typecheck`, `npm test`, and
  `npx next build` must all pass; then commit with a clear message and summarise done / next.
- Ask before changing the stack, scope or data model. State assumptions when something is ambiguous.
- Never hardcode secrets; never skip tests.

## Stack facts that are easy to get wrong

- **Next.js 16.4 with Cache Components on.** Any `cookies()`/session read must sit inside a
  `<Suspense>` boundary; every dashboard route segment therefore has a `loading.tsx`. Call
  `requireRole()` / `requireUser()` first in a page before using `new Date()` or the database.
- Next 16 renamed middleware to `src/proxy.ts`. It is **optimistic routing only**; real
  authorisation is `src/lib/rbac/guards.ts` (pages) and `authorizeRequest()` (actions/routes).
- **Prisma 7**: client is generated to `src/generated/prisma` (import from
  `@/generated/prisma/client`); the runtime uses `@prisma/adapter-neon` with the pooled
  `DATABASE_URL`; the CLI uses `DATABASE_URL_UNPOOLED` via `prisma.config.ts`.
- CHECK constraints live in hand-written SQL inside migrations (Prisma ignores them; no drift).
- Auth.js v5 (beta) credentials + JWT. The JWT is identity only; role/status come from the DB on
  every request. Bump `User.sessionVersion` to sign a user out everywhere (role change, suspend,
  password change/reset).
- `server-only` modules cannot be imported by Vitest except via the alias in `vitest.config.mts`.
- Emails: `EMAIL_PROVIDER=console` prints them (with links) in the dev-server log.
- Questions: one Zod schema (`src/lib/validation/question.ts`) is shared by the editor, Server
  Actions, the spreadsheet importer and the seed. The spreadsheet format lives in
  `src/lib/questions/spreadsheet/` (import, export and template use the same columns).
- Bank visibility rules: `src/lib/questions/access.ts` (`visibleBanksWhere` for queries).
- Mutating Route Handlers must call `isSameOriginRequest` (CSRF) before anything else.

## Conventions

- Pure, framework-free logic goes in `src/lib/domain/**` or other `src/lib/*` files with
  colocated `*.test.ts`. Server Actions return `ActionResult` (`src/lib/server/action-result.ts`)
  and always: authorise → rate-limit (if sensitive) → validate with Zod → act → audit.
- Feature code lives in `src/features/<domain>/` (`actions.ts`, `queries.ts`, `components/`).
- Never send answer keys to the client: student-facing data goes through whitelist serializers.
- Demo accounts: `admin@examflow.test`, `teacher@examflow.test`, `teacher2@examflow.test`,
  `student@examflow.test` (+ student2..12); password = `SEED_DEMO_PASSWORD` in `.env`.
