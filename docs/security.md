# ExamFlow — security, accessibility and quality notes

Reviewed in Phase 7 (2026-11-25). This document describes what the system protects, how, and
how each control is tested. It is written for the thesis and for whoever operates the system.

## What is protected, and from whom

| Asset                              | Threat                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------- |
| Answer keys and explanations       | A student reading them before or during an exam                         |
| Grades and results                 | Tampering by students; other students seeing them; early release        |
| Exam integrity (time, attempts)    | Extra time, extra attempts, changing answers after the deadline         |
| Accounts                           | Password guessing, session theft, privilege escalation, account lockout |
| Personal data (names, emails)      | Exposure to other users, logs or third parties                          |
| Availability during an exam window | Request floods, heavy downloads, database hiccups                       |

## Controls (mapped to the OWASP Top 10, 2021)

| OWASP                         | Control in ExamFlow                                                                                                                                                                                                                                                                                                     | Where                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| A01 Broken access control     | Role checks on every page (`requireRole`) and every Server Action / Route Handler (`authorizeRequest`), re-reading the user from the database; ownership inside queries (`ownedExamWhere`, `readableExamWhere`, `visibleBanksWhere`); `proxy.ts` only redirects early. Students only ever get allow-listed serialisers. | `src/lib/rbac/`, `src/lib/exams/access.ts`, `student-view.ts`, `results/review.ts`    |
| A02 Cryptographic failures    | argon2id password hashes; email and reset tokens are 256-bit random values stored only as SHA-256; HTTPS with HSTS; secrets only in environment variables.                                                                                                                                                              | `src/lib/auth/password.ts`, `tokens.ts`, `next.config.ts`                             |
| A03 Injection                 | Prisma queries and tagged `$queryRaw` only (no string-built SQL); Zod validation of every input; React escaping; email HTML escaping; CSV formula neutralisation; PDF text sanitising.                                                                                                                                  | `src/lib/validation/`, `email/templates.ts`, `export/table.ts`, `results/pdf-text.ts` |
| A04 Insecure design           | Server-side deadlines with lazy finalisation; one active attempt per student (unique index); row locks on saves and submission; opaque per-attempt option keys; answer key only after the window closes; grading in its own transaction; CHECK constraints for impossible grades.                                       | `src/features/attempts/`, `src/lib/domain/`, migrations                               |
| A05 Security misconfiguration | Strict security headers (CSP, frame-ancestors none, nosniff, referrer policy, permissions policy, COOP); `poweredByHeader` off; Server Action arguments never logged; production build makes no database calls.                                                                                                         | `next.config.ts`                                                                      |
| A06 Vulnerable components     | Exact version pins; releases older than two weeks; `npm audit --omit=dev` in CI (0 findings); overrides for patched transitive packages.                                                                                                                                                                                | `package.json`, `.github/workflows/ci.yml`                                            |
| A07 Authentication failures   | Rate limits per IP and per email on login, registration, email links and token use; generic error messages (no account enumeration); constant-time dummy hash for unknown emails; email verification before first login; `sessionVersion` revokes sessions on role change, suspension and password change.              | `src/features/auth/`, `src/lib/server/rate-limit*.ts`                                 |
| A08 Integrity failures        | CSRF: Server Actions are checked by Next.js; mutating Route Handlers require same-origin `Origin`/`Sec-Fetch-Site`; the cron endpoint needs a bearer secret compared in constant time; open-redirect-safe `callbackUrl`.                                                                                                | `src/lib/server/same-origin.ts`, `api/cron/daily`, `rbac/access.ts`                   |
| A09 Logging and monitoring    | Append-only audit log of sign-ins, account changes, publishing, grading, releases, exports, settings and every cron run (actor, IP, user agent, details); integrity events per attempt (never auto-fail).                                                                                                               | `src/lib/server/audit.ts`, `/admin/audit-log`                                         |
| A10 SSRF                      | The server never fetches user-supplied URLs; notification links are same-site paths only.                                                                                                                                                                                                                               | `features/notifications/actions.ts`                                                   |

### Availability

- Rate limits on autosave and integrity events per attempt, on starting attempts, on imports, on
  admin emails and (Phase 7) on generated downloads: 60 PDFs/exports per user per 10 minutes.
- Request size limits on autosave, events and imports (checked before parsing).
- Read-only database queries are retried on transient connection errors (Neon compute waking
  up, dropped WebSocket), with a 10-second connection timeout; writes are never repeated.
- Students' unsaved answers survive network loss (local queue + `sendBeacon`); the server is
  authoritative and accepts saves until 5 seconds after the deadline.

## Phase 7 review findings and fixes

| Finding                                                                      | Fix                                                                    |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| PDF and spreadsheet downloads (CPU-heavy) had no rate limit                  | Per-user limit, HTTP 429 with `Retry-After`                            |
| The health check ran its database query during the build                     | Marked request-time only (`connection()`), so it can never be frozen   |
| A dropped database connection failed the request                             | Retries for read-only queries; connection timeout                      |
| Sign-up page showed the form when self-registration was off                  | The page explains that sign-up is closed (the action already refused)  |
| Account menu's accessible name did not contain its visible text (WCAG 2.5.3) | Visible name is part of the accessible name                            |
| Grey helper text on selected cards was 4.38:1 (needs 4.5:1)                  | Muted text colour darkened; now about 5.4:1                            |
| Charts hidden from screen readers were still keyboard-focusable              | Chart keyboard layer off (the table alternative remains)               |
| Loading skeleton used `aria-label` without a role                            | `role="status"`                                                        |
| Runtime dependency audit: Prisma CLI config (`effect`), exceljs (`uuid`)     | Patched versions via `overrides`; shadcn CLI moved to dev dependencies |

Remaining accepted risks: a moderate `minimatch` advisory inside the shadcn command-line tool
(development only, never run by the app); integrity events are signals, not proof (by design);
the PDF slip cannot print characters outside Windows-1252 (shown as "?").

## How it is tested

| Layer                   | What                                                                                                                                                                                    | Command                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Unit (Vitest)           | Grading, timing, shuffling, analytics, decimal parsing, visibility rules, access rules, validation, CSV/XLSX/PDF output, retries, account policy (570 tests)                            | `npm test`                 |
| End-to-end (Playwright) | A student takes an exam (autosave, resume after reload, submit, immediate result, PDF); the teacher sees results, review, analytics and CSV; access control, CSRF, anonymous API access | `npm run test:e2e`         |
| Accessibility (axe)     | WCAG 2.1 A/AA rules on 23 pages for all roles plus the exam lobby, exam runner, result, teacher results, attempt review and analytics; no horizontal scrolling at 375 px                | part of `npm run test:e2e` |
| CI                      | Format, lint, typecheck, unit tests, runtime dependency audit, production build; E2E when a test database is configured                                                                 | `.github/workflows/ci.yml` |

Accessibility beyond automated checks: every chart has a table alternative; the exam runner is
keyboard-operable, labels the remaining time and moves focus to each new question's heading; forms
show errors next to fields; colours meet 4.5:1 for text.
