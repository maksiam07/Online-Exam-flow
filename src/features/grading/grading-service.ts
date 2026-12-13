import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { lockAttempt } from "@/features/attempts/locks";
import {
  gradeResponse,
  isAnswered,
  outcomeFor,
  penaltyCents,
  summarizeAttempt,
  type AttemptSummary,
} from "@/lib/domain/grading";
import { centsToMarks, marksToCents } from "@/lib/domain/marks";
import { parseStoredResponse } from "@/lib/exams/responses";
import { parseQuestionSnapshot } from "@/lib/exams/snapshot";

/**
 * Grading against the database. The pure engine (src/lib/domain/grading.ts) decides every
 * mark; this module only loads answers, stores grades and keeps the Result row in step.
 * The Prisma client is passed in (Server Actions, Route Handlers, scripts and cron share it).
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

const TX_OPTIONS = { timeout: 20_000, maxWait: 10_000 };

/**
 * (Re)grades a finished attempt. The caller must hold the attempt's row lock. Teacher grades
 * (MANUAL) are kept; everything else is recomputed from the frozen question snapshots, so
 * running it twice gives the same result.
 */
export async function gradeLocked(tx: Tx, attemptId: string): Promise<AttemptSummary> {
  const attempt = await tx.attempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: {
      examId: true,
      studentId: true,
      exam: { select: { negativeMarkPercent: true, passMarks: true } },
      answers: {
        select: {
          id: true,
          response: true,
          gradingStatus: true,
          awardedMarks: true,
          examQuestion: { select: { marks: true, snapshot: true } },
          _count: { select: { photos: true } },
        },
      },
    },
  });
  const percent = marksToCents(attempt.exam.negativeMarkPercent);
  const updates: Array<{ id: string; awarded: string | null; status: string }> = [];

  const items = attempt.answers.map((answer) => {
    const marksCents = marksToCents(answer.examQuestion.marks);
    const response = parseStoredResponse(answer.response);
    const extras = { photoCount: answer._count.photos };
    let gradingStatus = answer.gradingStatus;
    let awardedCents = answer.awardedMarks === null ? null : marksToCents(answer.awardedMarks);

    if (gradingStatus !== "MANUAL") {
      const grade = gradeResponse(
        parseQuestionSnapshot(answer.examQuestion.snapshot),
        response,
        { marksCents, penaltyCents: penaltyCents(marksCents, percent) },
        extras,
      );
      if (grade.status !== gradingStatus || grade.awardedCents !== awardedCents) {
        updates.push({
          id: answer.id,
          awarded: grade.awardedCents === null ? null : centsToMarks(grade.awardedCents),
          status: grade.status,
        });
      }
      gradingStatus = grade.status;
      awardedCents = grade.awardedCents;
    }
    return {
      marksCents,
      awardedCents,
      outcome: outcomeFor({
        answered: isAnswered(response, extras),
        gradingStatus,
        awardedCents,
        marksCents,
      }),
    };
  });

  if (updates.length > 0) {
    // One statement for all answers: a round trip per answer would make submitting slow.
    const rows = updates.map(
      (u) => Prisma.sql`(${u.id}::text, ${u.awarded}::numeric, ${u.status}::"GradingStatus")`,
    );
    await tx.$executeRaw`
      UPDATE "Answer" AS a
      SET "awardedMarks" = v.awarded, "gradingStatus" = v.status
      FROM (VALUES ${Prisma.join(rows)}) AS v(id, awarded, status)
      WHERE a.id = v.id`;
  }

  const summary = summarizeAttempt(items, marksToCents(attempt.exam.passMarks));
  const data = {
    score: centsToMarks(summary.scoreCents),
    maxScore: centsToMarks(summary.maxCents),
    percentage: summary.percentage.toFixed(2),
    passed: summary.passed,
    status: summary.status,
    correctCount: summary.correctCount,
    incorrectCount: summary.incorrectCount,
    unansweredCount: summary.unansweredCount,
  };
  await tx.result.upsert({
    where: { attemptId },
    create: { attemptId, examId: attempt.examId, studentId: attempt.studentId, ...data },
    update: data,
  });
  return summary;
}

/** Grades one finished attempt in its own transaction. Returns null if it is still running. */
export async function gradeAttempt(db: Db, attemptId: string): Promise<AttemptSummary | null> {
  return db.$transaction(async (tx) => {
    const attempt = await lockAttempt(tx, attemptId);
    if (!attempt || attempt.status === "IN_PROGRESS") return null;
    return gradeLocked(tx, attemptId);
  }, TX_OPTIONS);
}

/**
 * Grading runs right after an attempt closes, but separately: a grading problem must never
 * stop a student from submitting. Anything missed is picked up by `ensureResults`.
 */
export async function gradeAttemptSafely(db: Db, attemptId: string): Promise<void> {
  try {
    await gradeAttempt(db, attemptId);
  } catch (error) {
    console.error("[grading] could not grade attempt", attemptId, error);
  }
}

/** Grades finished attempts that have no result yet (self-healing; cheap when none). */
export async function ensureResults(
  db: Db,
  where: { examId?: string; studentId?: string },
): Promise<number> {
  const missing = await db.attempt.findMany({
    where: { ...where, status: { not: "IN_PROGRESS" }, result: { is: null } },
    select: { id: true },
    take: 200,
  });
  for (const { id } of missing) await gradeAttemptSafely(db, id);
  return missing.length;
}

// ───────────────────────────── Teacher grading ─────────────────────────────

export type ManualGradeOutcome =
  | {
      ok: true;
      attemptId: string;
      examId: string;
      previous: { awarded: string | null; status: string };
      summary: AttemptSummary;
    }
  | { ok: false; error: string };

/**
 * Sets a teacher's mark (0…question marks) and feedback on one answer of their own exam, or
 * with `awardedCents: null` hands it back to the automatic grader. The attempt's result is
 * recomputed in the same transaction.
 */
export async function setManualGrade(
  db: Db,
  input: {
    answerId: string;
    teacherId: string;
    awardedCents: number | null;
    feedback: string | null;
    now: Date;
  },
): Promise<ManualGradeOutcome> {
  return db.$transaction(async (tx) => {
    const head = await tx.answer.findFirst({
      where: { id: input.answerId, attempt: { exam: { createdById: input.teacherId } } },
      select: { attemptId: true },
    });
    if (!head)
      return { ok: false, error: "This answer no longer exists or is not yours to grade." };

    const attempt = await lockAttempt(tx, head.attemptId);
    if (!attempt) return { ok: false, error: "This attempt no longer exists." };
    if (attempt.status === "IN_PROGRESS") {
      return { ok: false, error: "The student is still taking this exam." };
    }

    const answer = await tx.answer.findUniqueOrThrow({
      where: { id: input.answerId },
      select: {
        awardedMarks: true,
        gradingStatus: true,
        examQuestion: { select: { marks: true } },
      },
    });
    const marksCents = marksToCents(answer.examQuestion.marks);
    if (
      input.awardedCents !== null &&
      (input.awardedCents < 0 || input.awardedCents > marksCents)
    ) {
      return { ok: false, error: `Marks must be between 0 and ${centsToMarks(marksCents)}.` };
    }

    await tx.answer.update({
      where: { id: input.answerId },
      data:
        input.awardedCents === null
          ? {
              gradingStatus: "UNGRADED",
              awardedMarks: null,
              feedback: input.feedback,
              gradedById: null,
              gradedAt: null,
            }
          : {
              gradingStatus: "MANUAL",
              awardedMarks: centsToMarks(input.awardedCents),
              feedback: input.feedback,
              gradedById: input.teacherId,
              gradedAt: input.now,
            },
    });
    const summary = await gradeLocked(tx, attempt.id);
    return {
      ok: true,
      attemptId: attempt.id,
      examId: attempt.examId,
      previous: {
        awarded: answer.awardedMarks === null ? null : answer.awardedMarks.toString(),
        status: answer.gradingStatus,
      },
      summary,
    };
  }, TX_OPTIONS);
}
