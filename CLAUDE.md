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
- Emails: `EMAIL_PROVIDER=console` prints them (with links) in the dev-server log; `smtp` sends
  through Gmail (App Password in `SMTP_PASS`); `resend` needs a domain. Sender = `env.emailFrom`.
  Locally the dev server runs on port 3001 (`APP_URL` must match, port 3000 is taken).
- Questions: one Zod schema (`src/lib/validation/question.ts`) is shared by the editor, Server
  Actions, the spreadsheet importer and the seed. The spreadsheet format lives in
  `src/lib/questions/spreadsheet/` (import, export and template use the same columns).
- Bank visibility rules: `src/lib/questions/access.ts` (`visibleBanksWhere` for queries).
- Mutating Route Handlers must call `isSameOriginRequest` (CSRF) before anything else.
- Exams: stored status DRAFT/PUBLISHED/ARCHIVED; the phase (scheduled/open/closed) is derived
  (`src/lib/exams/phase.ts`, which also defines what may be edited when). Publishing runs
  `planExam` (pure, `src/lib/exams/publish-plan.ts`) and `publishExam` (DB client passed in,
  `src/features/exams/publish-service.ts`), freezing question snapshots on `ExamQuestion`.
- Marks arithmetic: always via `src/lib/domain/marks.ts` (integer cents), never floats.
- Exam datetime inputs are converted to ISO in the browser (`src/lib/datetime-local.ts`);
  forms depending on timezone render client-only (`useIsClient`).
- Attempts: DB logic in `src/features/attempts/attempt-service.ts` (DB client passed in; row
  locks via `SELECT … FOR UPDATE`; lazy finalisation after deadline + `SAVE_GRACE_MS`).
  Students only ever get `toStudentQuestion` (`src/lib/exams/student-view.ts`) with opaque
  option keys `k0…` (`option-keys.ts`); translate keys back with `responseFromKeys`.
  Timing rules: `src/lib/domain/timing.ts`; shuffling: `src/lib/domain/shuffle.ts`.
- Grading: the pure engine is `src/lib/domain/grading.ts` (numeric answers via
  `src/lib/domain/decimal.ts`, never floats). `src/features/grading/grading-service.ts` stores
  grades (`gradeLocked` needs the attempt row lock; `ensureResults` grades anything missed).
  Finalising an attempt grades it afterwards, never inside the closing transaction.
- Results: release and review rules are `src/lib/results/visibility.ts`; students only get
  `toReviewItem` (`src/lib/results/review.ts`), which adds the answer key only when allowed.
  A PROVISIONAL result reads "Waiting for marking", never 0 or a fail (`src/lib/results/outcome.ts`).
- The seed simulates finished attempts for the closed diagnostic (`prisma/seed-attempts.ts`).
- Analytics: pure statistics in `src/lib/domain/analytics.ts`; loading in
  `src/features/analytics/queries.ts` (best attempt per student). Read access to results and
  analytics is `readableExamWhere` (teacher: own exams, admin: all); writes keep `ownedExamWhere`.
- Charts: `LazyBarChart` (Recharts loaded on demand); formats are named strings, never functions,
  because Server Components pass the props. Every chart has a table alternative.
- Exports: `src/lib/export/table.ts` (CSV neutralises formulas; XLSX writes typed cells). The PDF
  result slip is `src/features/results/pdf/result-document.tsx` (Helvetica: text goes through
  `pdfSafe`). Times in files and emails use `app.timezone` via `src/lib/datetime-zone.ts`.
- Notifications: texts and dedupe keys in `src/lib/notifications/messages.ts`; producers and email
  delivery in `src/features/notifications/notification-service.ts`. Actions call
  `notifyAfterResponse` (Next `after()`) and never send inline. `/api/cron/daily` (Bearer
  `CRON_SECRET`) closes expired attempts, grades, sends reminders and retries emails.
  Marking an attempt's last answer sends "Marked"; the teacher results page sends
  "Results available" for AFTER_CLOSE exams that have closed (dedupe keys make repeats silent).
- Admin: account rules in `src/lib/admin/user-policy.ts`; invitations use a 7-day password-reset
  token. Shared views (`exam-results-view.tsx`, `attempt-review-view.tsx`) take `canManage` /
  `canGrade`, so the admin pages are read-only.
- Database: read-only Prisma operations are retried on transient connection errors
  (`src/lib/server/db-retry.ts`, applied in `db.ts`); never retry writes.
- E2E: `e2e/` (Playwright + axe). `e2e/prepare-db.ts` (run with tsx by the global setup, because
  the generated Prisma client is ESM) recreates the E2E student and exam; specs read
  `e2e/.fixture.json`. Locally: `E2E_BASE_URL=http://localhost:3001 PW_CHANNEL=chrome npm run test:e2e`.
- Route handlers that touch the database without reading the request call `await connection()`
  first, so the build never runs (or freezes) them.
- If a CSS change does not show up in dev, Turbopack's cache is stale: stop the server and delete
  `.next/dev`.
- Look (modelled on a Learny-style template): tokens in `globals.css` (#FAFAFA page, white 18px
  cards, #262626 text, radius scale lg 6px / xl 18px). Inter for body text; Plus Jakarta Sans for
  the site name and headings (`font-display` / `font-heading`). The logo is the owner's artwork in
  `public/logo.png` (favicon, `icon.png`, `apple-icon.png` and the email header use it).
- Area accents: layouts set `data-area` (public, admin, teacher, student, insights = results and
  analytics, exam) via `components/layout/area.tsx`; the dashboard frame (`data-frame`) and main
  column (`data-scope`) take the colour through `:has()`. `--primary`, `--ring`, `--sidebar-*`,
  `--area-tint/-wash/-gradient/-hero` derive from `--area` in `globals.css`; never hard-code accent
  colours in components. Dark mode follows `prefers-color-scheme` (the `dark:` variant). Emoji are Fluent 3D PNGs in
  `public/emoji` (MIT) via `src/components/emoji.tsx`; `StatCard`/`EmptyState` turn the Lucide
  icon they receive into an emoji (`emojiForIcon`).
- Question pictures: `QuestionImage` rows (bytes in Postgres) are uploaded via
  `POST /api/question-images` and re-encoded by `src/lib/images/question-image.ts` (sharp; never
  import it into client code: browser-safe helpers are in `question-image-view.ts`). They are
  served only by `GET /api/question-images/[id]` after `canViewQuestionImage`
  (`src/lib/questions/image-access.ts`): students only for questions in their own attempts.
  Publishing freezes the picture into the snapshot and `ExamQuestion.imageId`; the daily job
  deletes unused pictures after a day. A picture always needs `imageAlt` (CHECK + Zod).
- Simple flow (Phase 11): menus (`nav-config.ts`) show only classes, exams, grading, results and
  admin Settings; hidden pages still exist by URL. UI words: "class" = `Subject`, "batch" = `Group`. Teachers sign
  up themselves but see no batch or student until an admin gives them a class
  (`src/features/classes/queries.ts`); students pick a batch at sign-up. Exam questions are
  written inside the exam (`saveExamQuestionAction`, private "Exam questions" bank).
- Answer photos: `AnswerPhoto` rows (bytes in Postgres) for ESSAY answers only, max 6. Upload:
  `POST /api/attempts/[attemptId]/answers/[answerId]/photos`; logic with the attempt row lock in
  `src/features/attempts/answer-photos.ts`; served by `GET /api/answer-photos/[photoId]` after
  `canViewAnswerPhoto`. Photos count as an answer (`gradeResponse` extras `photoCount`).
- Exam runner hooks (`src/features/attempts/client/`) must return stable identities
  (`useMemo`/`useCallback`): effects depend on them, and an unstable object re-runs effects on
  every timer tick.
- Form field ids come from `useFieldId` (`src/hooks/use-field-id.ts`; `TextField` does it itself):
  after a client navigation Next keeps the previous page hidden in the DOM, so fixed ids clash.

## Conventions

- Pure, framework-free logic goes in `src/lib/domain/**` or other `src/lib/*` files with
  colocated `*.test.ts`. Server Actions return `ActionResult` (`src/lib/server/action-result.ts`)
  and always: authorise → rate-limit (if sensitive) → validate with Zod → act → audit.
- Feature code lives in `src/features/<domain>/` (`actions.ts`, `queries.ts`, `components/`).
- Never send answer keys to the client: student-facing data goes through whitelist serializers.
- Demo accounts: `admin@examflow.test`, `teacher@examflow.test`, `teacher2@examflow.test`,
  `student@examflow.test` (+ student2..12); password = `SEED_DEMO_PASSWORD` in `.env`.
