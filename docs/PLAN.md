# ExamFlow — Approved Plan

Approved by the project owner on 2026-11-24 (Phase 0, "approve defaults").
This file is the reference for every later phase. Changes to stack, scope or data model need
the owner's approval and are recorded in the decision log at the bottom.

## Phases

| Phase | Scope                                                         | Status                      |
| ----- | ------------------------------------------------------------- | --------------------------- |
| 0     | Plan: folder structure, ERD, routes, assumptions              | ✅ approved                 |
| 1     | Scaffold, DB schema, auth, RBAC, layout, seed                 | ✅ approved, merged         |
| 2     | Question bank + CSV/XLSX import/export                        | ✅ approved, merged         |
| 3     | Exam builder, scheduling, assignment                          | ✅ approved, merged         |
| 4     | Exam-taking engine (timer, autosave, resume, auto-submit)     | ✅ done — awaiting approval |
| 5     | Grading engine, results, manual grading queue                 | ⏳                          |
| 6     | Analytics, exports, email notifications, admin dashboard      | ⏳                          |
| 7     | Hardening: security review, performance, accessibility, tests | ⏳                          |
| 8     | Deploy to Vercel, smoke-test production, docs                 | ⏳                          |

Every phase ends with: format, lint, typecheck, unit tests, production build, a commit on
branch `phase-N-…`, a summary, and a stop for approval (merge to `main` after approval).

## Stack

Next.js 16 (App Router, Turbopack, Cache Components, `proxy.ts`), React 19, TypeScript strict ·
Tailwind v4, shadcn/ui (Radix, "nova" preset) · Neon Postgres + Prisma 7 (`@prisma/adapter-neon`) ·
Auth.js v5 credentials + JWT, argon2id (`@node-rs/argon2`) · Zod 4, React Hook Form · Resend ·
papaparse, exceljs, `@react-pdf/renderer` · Recharts (lazy) · Vitest, Playwright + axe ·
ESLint 9 flat config, Prettier, GitHub Actions CI · Vercel (Hobby).

## Owner decisions (Phase 0 questions, defaults accepted)

1. **Database:** a separate Neon project `online-quiz-dev` (region ap-southeast-1) for development
   and tests, created via the Neon connector. Production uses a Neon database from the Vercel
   Marketplace, provisioned in Phase 8.
2. **Email:** Resend if a verifiable domain is available; otherwise Nodemailer + Gmail app password.
   Development uses `EMAIL_PROVIDER=console`. _Open: owner to confirm whether a domain exists (Phase 6/8)._
3. **Vercel plan:** Hobby. Cron runs once a day; "exam starting soon" becomes a next-24-hours digest.
4. **Auth library:** keep Auth.js v5; verification, reset and rate limiting are built in-house.
5. **Rate limiting:** Postgres table (`RateLimitBucket`), no extra service.

## Architecture rules

- Server Components by default; client components only for interactivity.
- `proxy.ts` = optimistic redirects. Authorisation = `requireRole/requireUser` in pages and
  `authorizeRequest` in Server Actions / Route Handlers, always re-reading the user from the DB.
- Ownership is enforced inside queries (`where: { id, createdById: me }`).
- Grading and answer keys never leave the server. Student DTOs are whitelist-serialised.
- Correctness never depends on cron: expired attempts are finalised lazily on read/submit;
  the daily cron is only a backup.

## Folder structure

```
docs/            thesis notes, ERD (erd.mmd), this plan
e2e/             Playwright specs (Phase 7)
prisma/          schema.prisma, migrations/, seed.ts
src/app/         (public)/ auth pages · (dashboard)/ admin|teacher|student|profile · (exam)/attempt (Phase 4) · api/
src/features/    one folder per domain: actions.ts, queries.ts, components/
src/components/  ui/ (shadcn), layout/, forms/, shared widgets
src/lib/         auth/, rbac/, server/, email/, validation/, domain/ (pure grading/timing/shuffle/analytics)
src/proxy.ts     optimistic route protection
```

## Route map

Public: `/`, `/login`, `/register` (students only), `/verify-email`, `/forgot-password`, `/reset-password`.

| Area    | Routes                                                                                                                                                                                                                                                |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin   | `/admin`, `/admin/users` (+`/new`, `/[id]`), `/admin/subjects` (+`/[id]`), `/admin/groups` (+`/[id]`), `/admin/reports`, `/admin/audit-log`, `/admin/settings`                                                                                        |
| Teacher | `/teacher`, `/teacher/banks`, `/teacher/questions` (+`/new`, `/[id]/edit`, `/import`), `/teacher/groups`, `/teacher/exams` (+`/new`, `/[id]`, `/[id]/edit`, `/[id]/assign`, `/[id]/results` (+`/[attemptId]`), `/[id]/analytics`), `/teacher/grading` |
| Student | `/student`, `/student/exams/[id]` (lobby), `/attempt/[attemptId]`, `/student/results` (+`/[attemptId]`)                                                                                                                                               |
| Shared  | `/notifications`, `/profile`, `/dashboard` (redirects to role home)                                                                                                                                                                                   |

API route handlers: `/api/auth/[...nextauth]`, `/api/attempts/[id]/{answers,events,submit,state}`,
`/api/questions/{import,export,template}`, `/api/exams/[id]/results/export`,
`/api/exams/[id]/analytics/export`, `/api/results/[attemptId]/pdf`, `/api/cron/daily`, `/api/health`.
All other mutations are Server Actions.

## RBAC matrix

| Capability                                                      | Admin    | Teacher                                 | Student                 |
| --------------------------------------------------------------- | -------- | --------------------------------------- | ----------------------- |
| Users, roles, subjects, teacher assignment, settings, audit log | ✅       | –                                       | –                       |
| Groups/classes                                                  | ✅ all   | ✅ own                                  | –                       |
| Question banks                                                  | read all | ✅ own + reuse SHARED in their subjects | –                       |
| Exams: build, schedule, assign                                  | read all | ✅ own, in assigned subjects            | –                       |
| Results, analytics, exports                                     | ✅ all   | ✅ own exams                            | own results, per policy |
| Manual grading                                                  | –        | ✅ own exams                            | –                       |
| Take exams                                                      | –        | –                                       | ✅ assigned only        |

Implemented as `PERMISSIONS` in `src/lib/rbac/permissions.ts`.

## Grading rules (Phase 5)

Penalty = exam `negativeMarkPercent` × question marks. Blank answers always score 0.

| Type                            | Full marks when                                                                           | Non-blank wrong |
| ------------------------------- | ----------------------------------------------------------------------------------------- | --------------- |
| Single choice / True-False      | selected = correct option                                                                 | −penalty        |
| Multiple choice, all-or-nothing | selected set = correct set                                                                | −penalty        |
| Multiple choice, partial        | `max(0, c/C − w/W) × marks`; if 0 → −penalty                                              |                 |
| Short answer                    | normalised (trim, collapse spaces, NFKC, case-fold unless case-sensitive) ∈ accepted list | −penalty        |
| Numeric                         | `                                                                                         | x − answer      | ≤ tolerance` | −penalty |
| Essay                           | teacher grades 0..marks; result PROVISIONAL until graded                                  | –               |

Total floored at 0. Arithmetic in integer hundredths. Difficulty p = mean(awarded/marks);
discrimination D = p(top 27%) − p(bottom 27%); "insufficient data" below 10 students.

## Assumptions

1. One role per user. Public sign-up creates students; admins create teachers/admins and can
   disable sign-up. Email verification is required before first login. Demo accounts use `*.test`.
2. Teachers own what they create; SHARED banks are reusable within a subject; admins read all.
3. Exams: DRAFT → PUBLISHED → ARCHIVED; upcoming/open/closed derive from the window. Questions
   and marks lock once attempts exist; questions are snapshotted into the exam at publish.
4. Random rules draw from a pool fixed at publish; each attempt samples with its own seed;
   every pick in a rule has equal marks.
5. Deadline = min(startedAt + duration, endsAt); late starters get the remainder (lobby warns);
   saves later than deadline + 5 s are rejected.
6. Results visibility IMMEDIATE | AFTER_CLOSE | MANUAL; review NONE | RESPONSES | FULL
   (default AFTER_CLOSE + RESPONSES). Class stats use each student's best attempt.
7. Negative marking per exam (% of question marks), off by default; totals never below 0.
8. Times stored in UTC, shown in the viewer's timezone; emails use the system timezone setting.
9. Imports ≤ 2 MB / 1,000 rows; per-row errors; valid rows imported in one transaction.
10. Passwords 8–128 characters, no composition rules. English UI. Essays included in the MVP.
11. Working name "ExamFlow" (`src/lib/config.ts`).

## Decision log

| Date       | Decision                                                                                                                | Why                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 2026-11-24 | Keep **Cache Components** (Next 16.4 default)                                                                           | Future default; per-segment `loading.tsx` + Suspense gives streaming dashboards.                      |
| 2026-11-24 | CSP via headers with `script-src 'unsafe-inline'` (no nonces)                                                           | Nonce CSP is incompatible with partial prerendering; all other directives locked down.                |
| 2026-11-24 | Pin **Prisma 7.10.1**                                                                                                   | npm `latest` tag pointed at a Prisma 8 release candidate.                                             |
| 2026-11-24 | Env names `DATABASE_URL` (pooled) / `DATABASE_URL_UNPOOLED` (direct)                                                    | Match what the Vercel Neon integration injects.                                                       |
| 2026-11-24 | Email verification and password reset require a button press (POST)                                                     | Mail scanners pre-fetching links cannot consume tokens.                                               |
| 2026-11-24 | `sessionVersion` on User                                                                                                | Lets role changes, suspension and password changes revoke JWT sessions immediately.                   |
| 2026-11-24 | `activeLock` + unique index for one active attempt                                                                      | Schema-native (no raw partial index), enforced by Postgres.                                           |
| 2026-11-24 | Teachers may add topics to subjects they teach (editor + import)                                                        | Topic tags must be quick to create; admins still own subjects. _(Assumption, Phase 2)_                |
| 2026-11-24 | Questions used in an exam are archived, not deleted                                                                     | Keeps historical results and analytics intact.                                                        |
| 2026-11-24 | Copying questions only within the same subject                                                                          | Topics belong to a subject; avoids orphaned topic links.                                              |
| 2026-11-24 | Import is two stateless requests (validate → commit re-parses the file)                                                 | No file storage on Vercel; what is imported is exactly what was shown.                                |
| 2026-11-24 | One spreadsheet format for import, export and template                                                                  | Exported files round-trip; seed data uses the same parser.                                            |
| 2026-11-24 | CSV export neutralises formula injection; XLSX writes text cells                                                        | OWASP CSV-injection guidance.                                                                         |
| 2026-11-24 | Route handlers that mutate check Origin / Sec-Fetch-Site                                                                | Server Actions get CSRF checks from Next.js; route handlers do not.                                   |
| 2026-11-24 | `logging.serverFunctions: false`                                                                                        | The dev server otherwise logs Server Action arguments, including login passwords.                     |
| 2026-11-24 | npm audit: 9 findings in CLI/tooling deps (Prisma config, shadcn CLI, exceljs→uuid)                                     | None reachable at runtime; re-assess in Phase 7.                                                      |
| 2026-11-24 | Random-rule pools are disjoint; the most specific rule claims questions first                                           | A question can appear at most once per attempt; "2 hard SQL" is not starved by "5 SQL".               |
| 2026-11-24 | Exam window must be at least as long as the duration                                                                    | Otherwise the duration is meaningless; late starters still get only the remaining window.             |
| 2026-11-24 | After the first attempt only title, instructions, end time (extend), attempts (increase) and result settings may change | Nothing that changes a grade or shortens anyone's time can be edited mid-exam.                        |
| 2026-11-24 | Unpublish allowed until the first attempt; it discards pools and snapshots                                              | Lets teachers fix mistakes without ever changing an exam someone has seen.                            |
| 2026-11-24 | Exam subject is fixed at creation                                                                                       | Question pools and topics are per subject.                                                            |
| 2026-11-24 | Teachers manage their own classes; classes of a subject they teach are also assignable                                  | Admin class management arrives with the admin area (Phase 6). _(Assumption, Phase 3)_                 |
| 2026-11-24 | Publish/unpublish logic takes the DB client as a parameter                                                              | The Server Action and the seed share exactly the same code.                                           |
| 2026-11-24 | Each attempt's layout (question order, rule picks, option order) is stored as Answer rows when it starts                | Resume, grading and review all read one fixed layout; the seed is kept for audit.                     |
| 2026-11-24 | Seeded PRNG: mulberry32, with FNV-1a sub-seeds per question                                                             | Reproducible shuffles; one question's option order never depends on another's.                        |
| 2026-11-24 | Students see opaque per-attempt option keys (`k0`, `k1`, …), never option ids                                           | Ids are time-ordered or numbered; sorting them would reveal the authoring order and undo the shuffle. |
| 2026-11-24 | Saves and submission lock the Attempt row (`SELECT … FOR UPDATE`)                                                       | A save can never land during or after finalisation.                                                   |
| 2026-11-24 | Per-answer revision numbers; older saves are ignored; time spent is cumulative and capped by elapsed time               | Retries, duplicates and out-of-order requests are harmless.                                           |
| 2026-11-24 | Saves are accepted until deadline + 5 s, then rejected with 409                                                         | Covers the network latency of the last autosave, nothing more.                                        |
| 2026-11-24 | Lazy finalisation: any read or write after deadline + grace closes the attempt with `submittedAt = deadline`            | No background workers on Vercel; the Phase 6 cron is only a backup.                                   |
| 2026-11-24 | Unsaved answers are kept in localStorage and sent with `sendBeacon` when the page is hidden                             | Survives refreshes, crashes and offline periods; the server stays authoritative.                      |
| 2026-11-24 | Client clock offset from the round-trip midpoint; the deadline is enforced only on the server                           | Changing the computer's clock gains nothing.                                                          |
| 2026-11-24 | Integrity events: tab hidden, window blur ≥ 2 s, fullscreen exit; max 500 per attempt; never auto-fail                  | Signals for the teacher, shown to the student, and cannot flood the database.                         |
| 2026-11-24 | Time-outs (including the browser's own auto-submit) are stored as EXPIRED / TIMEOUT                                     | Teachers can tell "submitted" from "time ran out".                                                    |
