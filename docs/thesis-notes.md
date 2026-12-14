# ExamFlow — notes for the thesis

Material for the report: what was built, how it works, the design decisions behind it, how it
was tested, and its limits. The approved plan and the full decision log are in
[`PLAN.md`](PLAN.md); security is covered in [`security.md`](security.md); operating the
system in [`deployment.md`](deployment.md); the data model in [`erd.mmd`](erd.mmd).

## 1. Aim and scope

An online examination and quiz system for a university course, with three roles:

- **Administrators** manage accounts, subjects, classes and settings, and see every result,
  report and audit entry.
- **Teachers** build question banks (with CSV/Excel import and export), assemble exams from
  fixed questions and random rules, schedule and assign them, grade essays, release results and
  study analytics.
- **Students** take timed exams in a resilient interface and see results according to each
  exam's release and review policy.

Grading is automatic for single and multiple choice, true/false, short answer and numeric
questions (with partial credit and optional negative marking); essays are graded by teachers.
Any question can carry a picture (diagram, graph or photo) with a written description for
screen readers; students can enlarge it during the exam. Written answers may be typed or
handwritten on paper and photographed (up to six pages); the teacher marks them.

## 2. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI<br/>Server Components + client islands]
    Runner[Exam runner<br/>autosave queue, server clock]
  end
  subgraph Vercel["Vercel (sin1)"]
    Proxy[proxy.ts<br/>optimistic redirects]
    Pages[Pages<br/>requireRole / requireUser]
    Actions[Server Actions<br/>authorise → validate → act → audit]
    Routes[Route Handlers<br/>attempt API, exports, PDF, cron]
    Domain[Pure domain modules<br/>grading, timing, shuffle, analytics]
  end
  DB[(Neon Postgres<br/>ap-southeast-1)]
  Mail[Email provider]
  Cron[Vercel Cron<br/>daily]
  UI --> Proxy --> Pages
  UI --> Actions
  Runner --> Routes
  Pages & Actions & Routes --> Domain
  Pages & Actions & Routes --> DB
  Actions -. after response .-> Mail
  Cron --> Routes
```

- **Next.js 16 App Router** with Cache Components: page shells are prerendered and user data
  streams in; each signed-in area reads the session inside a Suspense boundary.
- **Layering:** pure, framework-free logic in `src/lib/**` (unit-tested), database services in
  `src/features/**` (the DB client is passed in, so the seed, the cron and the actions share the
  same code), UI in `src/app/**` and `components/`.
- **Data:** PostgreSQL (Neon, serverless) through Prisma 7 with the Neon driver adapter;
  24 models, two migrations, CHECK constraints written by hand for invariants Prisma cannot
  express (one assignee per assignment, score ranges, non-negative marks).
- **Size:** about 26,500 lines of application TypeScript, 50 pages, 13 route handlers.

## 3. Key mechanisms

### 3.1 Exams that cannot be edited under students' feet

Publishing freezes a **snapshot** of every question (stem, options, key) on the exam. Grading
and review read only snapshots, so later edits to the bank never change a running or finished
exam. Once anyone has started, only safe settings (title, instructions, extending the end,
more attempts, result settings) may change (`src/lib/exams/phase.ts`).

### 3.2 Taking an exam

- **Per-attempt layout:** question order, random-rule picks and option order are drawn with a
  seeded PRNG (mulberry32, FNV-1a sub-seeds) and stored when the attempt starts, so a reload or
  another device shows the same exam.
- **No answer key in the browser:** students receive whitelisted question data with opaque
  option keys (`k0`, `k1`, …) that are meaningless outside the attempt.
- **Server time is the only clock:** deadline = min(start + duration, window end); the client
  computes its offset from the server and only displays time. Saves are accepted up to 5 s after
  the deadline; any later read or write closes the attempt ("lazy finalisation"), and a daily
  job is the backup.
- **Resilience:** answers are kept in local storage and sent with revision numbers (late or
  duplicate saves are ignored); `sendBeacon` flushes them when the page is hidden.
- **Integrity signals** (tab hidden, window blur, fullscreen exit) are recorded and shown to the
  teacher, never used to fail a student automatically.
- **Concurrency:** every save and the submission lock the attempt row (`SELECT … FOR UPDATE`); a
  unique index allows only one in-progress attempt per student and exam.

### 3.3 Grading

The engine (`src/lib/domain/grading.ts`) is pure and works in integer hundredths of a mark:

| Type                       | Full marks when                            | Wrong, non-blank |
| -------------------------- | ------------------------------------------ | ---------------- |
| Single choice / true-false | the correct option is chosen               | − penalty        |
| Multiple choice (partial)  | `max(0, c/C − w/W) × marks`                | − penalty        |
| Short answer               | normalised text matches an accepted answer | − penalty        |
| Numeric                    | `\|x − answer\| ≤ tolerance` (exact)       | − penalty        |
| Essay                      | the teacher grades 0..marks                | –                |

Penalty = negative-marking % × marks; blanks are never penalised; totals never go below 0.
Numbers are compared as exact decimals (BigInt), because floating point misjudges boundaries
(0.1 + 0.2 ≠ 0.3). Grading runs right after an attempt closes, in its own transaction, so a
grading fault can never block a submission; missing results are graded when viewed.

### 3.4 Analytics (classical test theory)

For each exam, from each student's best attempt: mean, median, standard deviation, range, pass
rate and a score histogram; per question:

- **Difficulty** p = mean over students of (score on the item ÷ item marks), clamped to 0..1.
- **Discrimination** D = p(top 27 %) − p(bottom 27 %), ranking students by total score;
  reported only with at least 10 answers. Bands follow Ebel (≥ 0.4 very good … < 0.2 poor;
  negative = check the key).
- Answer-choice frequencies (distractor analysis), skip rate, time per question, and
  performance per topic.

### 3.5 Results, notifications and administration

- Results are released immediately, after the exam closes, or by the teacher; review shows
  nothing, the student's answers, or answers plus the key (the key only after the window closes,
  so early finishers cannot pass it on).
- Notifications (exam assigned, starting within 24 hours, results available) appear in the app
  and by email. Each has a de-duplication key, so retries never notify twice; emails are sent
  after the response and retried by the daily job.
- Exports: CSV and Excel (formula injection neutralised) and a PDF result slip.
- Administration: invitations instead of admin-chosen passwords, role and suspension rules that
  prevent lock-out, subjects and teachers, all classes, platform reports and an audit log.

### 3.6 The simple flow (Phase 11)

The owner asked for a simpler product, so the menus show only the everyday path; every other
page still works by URL and nothing was deleted.

1. A teacher signs up and verifies the email; administrators get a notice. Until an
   administrator gives the teacher a **class** (a subject), the teacher sees no batch or student.
2. The class page lists the class's batches and the teacher's exams; "New exam" starts an exam
   for that class with only the essential settings (the rest are under "More settings").
3. Questions of every type are written inside the exam (stored in a private "Exam questions"
   bank, so validation and publish snapshots are unchanged).
4. The teacher invites whole **batches** or picks students (search by name, email or batch);
   invited students get an in-app and email notification.
5. Students choose their batch at sign-up, see the exam with its details, take it, and see the
   automatically graded result ("Waiting for marking" until written answers are marked; never a
   misleading 0 or fail).

Photos of handwritten answers (`AnswerPhoto`) are uploaded one request per photo while the
attempt accepts saves (row lock, owner and deadline checks), re-encoded on the server, and served
only to the student, the exam's teacher and administrators. A photo-only answer counts as
answered and is queued for manual marking.

## 4. Security (summary)

Server-side authorisation on every page, action and route with ownership checks inside queries;
whitelisted student data; argon2id passwords and hashed single-use tokens; rate limits on
sign-in, sign-up, email links, saves and downloads; CSRF checks; strict security headers; an
append-only audit log. The OWASP Top 10 mapping and the Phase 7 findings are in
[`security.md`](security.md).

## 5. Testing and evaluation

| Level                  | Tool                                | Scope                                                                                                                                 | Result             |
| ---------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Unit                   | Vitest                              | Pure modules: grading, decimals, timing, shuffling, analytics, visibility, access rules, validation, exports, PDF, retries (52 files) | 615 passing        |
| End-to-end             | Playwright                          | Exam (autosave, resume, submit, result, PDF); results, analytics, CSV; access, CSRF; pictures; simple flow with answer photos         | 59 passing         |
| Accessibility          | axe-core (WCAG 2.1 AA)              | 24 pages across all roles plus the exam flow pages; phone width                                                                       | 0 serious/critical |
| Static                 | TypeScript strict, ESLint, Prettier | Whole code base                                                                                                                       | clean              |
| Dependencies           | npm audit                           | Runtime dependencies                                                                                                                  | 0 findings         |
| Continuous integration | GitHub Actions                      | All of the above except E2E (E2E when a test database is configured) plus the production build                                        | on every push      |

Manual verification in a browser accompanied every phase (recorded in the phase commits),
including forged requests, expired attempts, concurrent submissions and answer-key leakage
checks of the HTML and the React Server Component payload.

## 6. Limitations

- **Email** is sent through a Gmail account (SMTP with an App Password, see `deployment.md`):
  about 500 messages a day, and first messages may land in spam because they come from a
  personal address. Sending from a verified domain through Resend (already supported) removes
  both limits.
- **Proctoring** is limited to browser focus and fullscreen signals; it cannot detect a second
  device or another person. Signals are meant for the teacher's judgement.
- **Daily job only** (Vercel Hobby): "starting soon" reminders are a once-a-day digest. Correctness
  never depends on the job.
- **PDF slip** uses a built-in font, so names in non-Latin scripts print as "?". It lists
  question text only, without pictures.
- **Pictures** are added in the question editor; the spreadsheet import and export carry text
  only. They are stored in the database (about 0.1–0.4 MB each after re-encoding).
- **Answer photos** are stored in the database too (up to six per written answer, about
  0.2–0.6 MB each); a large course would move them to object storage. The PDF slip does not
  include them.
- **Scale:** analytics and reports load results into memory (bounded queries); fine for courses
  of hundreds of students, not for a whole university without SQL-side aggregation.
- **Item analysis** follows classical test theory; small classes (< 10) get no discrimination
  index and noisy difficulty values.

## 7. Future work

A verified sending domain (Resend) instead of Gmail; an embedded Unicode font for PDFs; item response theory and reliability
(KR-20 / Cronbach's α) when every student receives the same items; question versioning in banks;
LTI integration with a learning management system; per-user notification preferences; more
question types (matching, ordering, file upload).
