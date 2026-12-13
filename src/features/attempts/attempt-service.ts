import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { SubmitReason } from "@/generated/prisma/enums";
import { gradeAttemptSafely } from "@/features/grading/grading-service";
import { SAVE_GRACE_MS, acceptsWrites, computeDeadline, isPastGrace } from "@/lib/domain/timing";
import { assignedToStudentWhere } from "@/lib/exams/access";
import { buildAttemptLayout, type LayoutQuestion } from "@/lib/exams/attempt-layout";
import {
  MAX_PROCTOR_EVENTS_PER_ATTEMPT,
  canStartAttempt,
  type ProctorBatch,
  type SaveBatch,
} from "@/lib/exams/attempt-rules";
import { displayOrder, responseFromKeys } from "@/lib/exams/option-keys";
import { examPhase } from "@/lib/exams/phase";
import { validateResponse } from "@/lib/exams/responses";
import { parseQuestionSnapshot } from "@/lib/exams/snapshot";
import { toStudentQuestion, type StudentQuestion } from "@/lib/exams/student-view";
import { decimalString } from "@/lib/questions/persist";
import { lockAttempt } from "./locks";

/**
 * Attempt lifecycle. The Prisma client is passed in so the same logic serves Server Actions,
 * Route Handlers, the seed and (later) the cron job. Every state change on an attempt takes a
 * row lock (SELECT … FOR UPDATE) so an autosave and a submission can never interleave.
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

export type FinalizeOutcome = { status: "SUBMITTED" | "EXPIRED"; alreadyFinal: boolean } | null;

/** Closes an attempt exactly once. TIMEOUT/SYSTEM count as submitted at the deadline. */
async function finalizeLocked(
  tx: Tx,
  attempt: { id: string; status: string; deadlineAt: Date },
  reason: SubmitReason,
  now: Date,
): Promise<FinalizeOutcome> {
  if (attempt.status !== "IN_PROGRESS") {
    return { status: attempt.status === "SUBMITTED" ? "SUBMITTED" : "EXPIRED", alreadyFinal: true };
  }
  const status = reason === "STUDENT" ? "SUBMITTED" : "EXPIRED";
  const submittedAt =
    reason === "STUDENT" ? now : new Date(Math.min(now.getTime(), attempt.deadlineAt.getTime()));
  await tx.attempt.update({
    where: { id: attempt.id },
    data: { status, submitReason: reason, submittedAt, activeLock: null },
  });
  return { status, alreadyFinal: false };
}

/** Closes the attempt, then grades it (grading cannot undo or block the close). */
export async function finalizeAttempt(
  db: Db,
  attemptId: string,
  reason: SubmitReason,
  now: Date,
): Promise<FinalizeOutcome> {
  const outcome = await db.$transaction(async (tx) => {
    const attempt = await lockAttempt(tx, attemptId);
    return attempt ? finalizeLocked(tx, attempt, reason, now) : null;
  });
  if (outcome && !outcome.alreadyFinal) await gradeAttemptSafely(db, attemptId);
  return outcome;
}

/** Lazy finalisation: closes every attempt whose time is definitely up. */
export async function finalizeExpiredAttempts(
  db: Db,
  where: { examId?: string; studentId?: string },
  now: Date,
): Promise<number> {
  const expired = await db.attempt.findMany({
    where: {
      ...where,
      status: "IN_PROGRESS",
      deadlineAt: { lt: new Date(now.getTime() - SAVE_GRACE_MS) },
    },
    select: { id: true },
  });
  for (const { id } of expired) await finalizeAttempt(db, id, "TIMEOUT", now);
  return expired.length;
}

// ─────────────────────────────── Start ───────────────────────────────

export type StartOutcome =
  { ok: true; attemptId: string; resumed: boolean } | { ok: false; message: string };

export async function startAttempt(
  db: Db,
  input: { examId: string; studentId: string; now: Date; seed: number; userAgent: string | null },
): Promise<StartOutcome> {
  const { examId, studentId, now } = input;
  await finalizeExpiredAttempts(db, { examId, studentId }, now);

  const exam = await db.exam.findFirst({
    where: { id: examId, status: "PUBLISHED", ...assignedToStudentWhere(studentId) },
    select: {
      id: true,
      status: true,
      startsAt: true,
      endsAt: true,
      durationMinutes: true,
      maxAttempts: true,
      shuffleQuestions: true,
      shuffleOptions: true,
      rules: { select: { id: true, position: true, count: true } },
      questions: { select: { id: true, ruleId: true, position: true, snapshot: true } },
    },
  });
  if (!exam) return { ok: false, message: "This exam is not available to you." };

  const [active, attemptsUsed] = await Promise.all([
    db.attempt.findFirst({
      where: { examId, studentId, status: "IN_PROGRESS" },
      select: { id: true },
    }),
    db.attempt.count({ where: { examId, studentId } }),
  ]);
  if (active) return { ok: true, attemptId: active.id, resumed: true };

  const check = canStartAttempt({
    phase: examPhase(exam, now),
    attemptsUsed,
    maxAttempts: exam.maxAttempts,
    hasActiveAttempt: false,
  });
  if (!check.ok) return { ok: false, message: check.message };

  const toLayout = (q: (typeof exam.questions)[number]): LayoutQuestion & { position: number } => {
    const snapshot = parseQuestionSnapshot(q.snapshot);
    return {
      examQuestionId: q.id,
      type: snapshot.type,
      optionIds: snapshot.options.map((o) => o.id),
      position: q.position,
    };
  };
  const layout = buildAttemptLayout({
    fixed: exam.questions.filter((q) => q.ruleId === null).map(toLayout),
    rules: exam.rules.map((r) => ({
      id: r.id,
      position: r.position,
      count: r.count,
      pool: exam.questions
        .filter((q) => q.ruleId === r.id)
        .sort((a, b) => a.position - b.position)
        .map(toLayout),
    })),
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    seed: input.seed,
  });

  try {
    const attempt = await db.$transaction(async (tx) => {
      const created = await tx.attempt.create({
        data: {
          examId,
          studentId,
          attemptNo: attemptsUsed + 1,
          seed: input.seed,
          startedAt: now,
          deadlineAt: computeDeadline(now, exam.durationMinutes, exam.endsAt),
          lastSeenAt: now,
          userAgent: input.userAgent,
        },
        select: { id: true },
      });
      await tx.answer.createMany({
        data: layout.map((item) => ({
          attemptId: created.id,
          examQuestionId: item.examQuestionId,
          position: item.position,
          optionOrder: item.optionOrder,
        })),
      });
      return created;
    });
    return { ok: true, attemptId: attempt.id, resumed: false };
  } catch (error) {
    // Two "Start" clicks at once: the unique (examId, studentId, activeLock) index lets only one
    // through; the other simply resumes it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await db.attempt.findFirst({
        where: { examId, studentId, status: "IN_PROGRESS" },
        select: { id: true },
      });
      if (existing) return { ok: true, attemptId: existing.id, resumed: true };
      return { ok: false, message: "Please try again." };
    }
    throw error;
  }
}

// ─────────────────────────────── Read ───────────────────────────────

export type AttemptView = {
  id: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "EXPIRED";
  examId: string;
  examTitle: string;
  requireFullscreen: boolean;
  startedAt: Date;
  deadlineAt: Date;
  flagCount: number;
  questions: StudentQuestion[];
};

/** Loads a student's own attempt (finalising it first if its time is up). */
export async function getAttemptForStudent(
  db: Db,
  attemptId: string,
  studentId: string,
  now: Date,
): Promise<AttemptView | null> {
  const head = await db.attempt.findFirst({
    where: { id: attemptId, studentId },
    select: { id: true, status: true, deadlineAt: true },
  });
  if (!head) return null;
  if (head.status === "IN_PROGRESS" && isPastGrace(head.deadlineAt, now)) {
    await finalizeAttempt(db, attemptId, "TIMEOUT", now);
  }

  const attempt = await db.attempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: {
      id: true,
      status: true,
      startedAt: true,
      deadlineAt: true,
      flagCount: true,
      exam: { select: { id: true, title: true, requireFullscreen: true } },
      answers: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          optionOrder: true,
          response: true,
          flagged: true,
          revision: true,
          timeSpentMs: true,
          examQuestion: { select: { marks: true, snapshot: true } },
          photos: {
            orderBy: { createdAt: "asc" },
            select: { id: true, width: true, height: true },
          },
        },
      },
    },
  });

  return {
    id: attempt.id,
    status: attempt.status,
    examId: attempt.exam.id,
    examTitle: attempt.exam.title,
    requireFullscreen: attempt.exam.requireFullscreen,
    startedAt: attempt.startedAt,
    deadlineAt: attempt.deadlineAt,
    flagCount: attempt.flagCount,
    questions:
      attempt.status === "IN_PROGRESS"
        ? attempt.answers.map((a) =>
            toStudentQuestion(
              parseQuestionSnapshot(a.examQuestion.snapshot),
              a,
              decimalString(a.examQuestion.marks),
            ),
          )
        : [],
  };
}

// ─────────────────────────────── Save ───────────────────────────────

export type SaveOutcome =
  | {
      status: "OK";
      deadlineAt: Date;
      saved: Array<{ answerId: string; revision: number }>;
      rejected: Array<{ answerId: string; error: string }>;
    }
  | { status: "CLOSED" | "NOT_FOUND" };

/**
 * Applies a batch of autosaves. A save only wins if its revision is newer than the stored one,
 * so a slow, older request can never overwrite a newer answer. Time spent is cumulative and
 * capped at the real elapsed time, so it cannot be inflated by the client.
 */
export async function saveAnswers(
  db: Db,
  input: { attemptId: string; studentId: string; batch: SaveBatch; now: Date },
): Promise<SaveOutcome> {
  const { attemptId, studentId, batch, now } = input;
  let closedNow = false;
  const outcome = await db.$transaction(
    async (tx) => {
      const attempt = await lockAttempt(tx, attemptId);
      if (!attempt || attempt.studentId !== studentId) return { status: "NOT_FOUND" as const };
      if (attempt.status !== "IN_PROGRESS") return { status: "CLOSED" as const };
      if (!acceptsWrites(attempt.deadlineAt, now)) {
        closedNow = !(await finalizeLocked(tx, attempt, "TIMEOUT", now))?.alreadyFinal;
        return { status: "CLOSED" as const };
      }

      const ids = batch.answers.map((a) => a.answerId);
      const rows = await tx.answer.findMany({
        where: { attemptId, id: { in: ids } },
        select: {
          id: true,
          revision: true,
          timeSpentMs: true,
          optionOrder: true,
          examQuestion: { select: { snapshot: true } },
        },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      const elapsed = Math.max(0, now.getTime() - attempt.startedAt.getTime());
      const saved: Array<{ answerId: string; revision: number }> = [];
      const rejected: Array<{ answerId: string; error: string }> = [];

      for (const item of batch.answers) {
        const row = byId.get(item.answerId);
        if (!row) {
          rejected.push({ answerId: item.answerId, error: "Unknown question." });
          continue;
        }
        const timeSpentMs = Math.max(row.timeSpentMs, Math.min(item.timeSpentMs, elapsed));
        if (item.revision <= row.revision) {
          // Stale or time-only update: keep the stored answer, refresh the time spent.
          if (timeSpentMs !== row.timeSpentMs) {
            await tx.answer.update({ where: { id: row.id }, data: { timeSpentMs } });
          }
          saved.push({ answerId: row.id, revision: row.revision });
          continue;
        }
        const snapshot = parseQuestionSnapshot(row.examQuestion.snapshot);
        const optionIds = snapshot.options.map((o) => o.id);
        // The browser speaks in per-attempt keys ("k0", "k1", …); translate back to real ids.
        const raw = responseFromKeys(item.response, displayOrder(row.optionOrder, optionIds));
        const check = validateResponse({ type: snapshot.type, optionIds }, raw);
        if (!check.ok) {
          rejected.push({ answerId: row.id, error: check.error });
          continue;
        }
        await tx.answer.update({
          where: { id: row.id },
          data: {
            response: check.value === null ? Prisma.DbNull : check.value,
            flagged: item.flagged,
            revision: item.revision,
            answeredAt: check.value === null ? null : now,
            timeSpentMs,
          },
        });
        saved.push({ answerId: row.id, revision: item.revision });
      }
      await tx.attempt.update({ where: { id: attemptId }, data: { lastSeenAt: now } });
      return { status: "OK" as const, deadlineAt: attempt.deadlineAt, saved, rejected };
    },
    { timeout: 15_000, maxWait: 10_000 },
  );
  if (closedNow) await gradeAttemptSafely(db, attemptId);
  return outcome;
}

// ─────────────────────────────── Proctoring ───────────────────────────────

/** Records focus events. Never affects the grade; teachers see the count and timeline. */
export async function recordProctorEvents(
  db: Db,
  input: { attemptId: string; studentId: string; batch: ProctorBatch; now: Date },
): Promise<{ recorded: number; flagCount: number } | null> {
  const { attemptId, studentId, batch, now } = input;
  return db.$transaction(async (tx) => {
    const attempt = await lockAttempt(tx, attemptId);
    if (!attempt || attempt.studentId !== studentId || attempt.status !== "IN_PROGRESS")
      return null;
    const existing = await tx.proctorEvent.count({ where: { attemptId } });
    const room = Math.max(0, MAX_PROCTOR_EVENTS_PER_ATTEMPT - existing);
    const events = batch.events.slice(0, room);
    if (events.length > 0) {
      await tx.proctorEvent.createMany({
        data: events.map((e) => ({
          attemptId,
          type: e.type,
          occurredAt: new Date(e.occurredAt),
          receivedAt: now,
          awayMs: e.awayMs ?? null,
          questionPosition: e.questionPosition ?? null,
        })),
      });
    }
    const updated = await tx.attempt.update({
      where: { id: attemptId },
      data: { flagCount: { increment: events.length } },
      select: { flagCount: true },
    });
    return { recorded: events.length, flagCount: updated.flagCount };
  });
}
