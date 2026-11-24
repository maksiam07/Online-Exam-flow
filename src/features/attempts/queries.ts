import "server-only";
import { availableMinutes } from "@/lib/domain/timing";
import { assignedToStudentWhere } from "@/lib/exams/access";
import { canStartAttempt } from "@/lib/exams/attempt-rules";
import { examPhase } from "@/lib/exams/phase";
import { decimalString } from "@/lib/questions/persist";
import { db } from "@/lib/server/db";
import { finalizeExpiredAttempts } from "./attempt-service";

/** Everything the exam lobby shows a student, after closing any attempt whose time is up. */
export async function getStudentExamLobby(studentId: string, examId: string, now: Date) {
  await finalizeExpiredAttempts(db, { examId, studentId }, now);
  const exam = await db.exam.findFirst({
    where: {
      id: examId,
      status: { in: ["PUBLISHED", "ARCHIVED"] },
      ...assignedToStudentWhere(studentId),
    },
    select: {
      id: true,
      title: true,
      instructions: true,
      status: true,
      startsAt: true,
      endsAt: true,
      durationMinutes: true,
      totalMarks: true,
      passMarks: true,
      maxAttempts: true,
      negativeMarkPercent: true,
      requireFullscreen: true,
      resultsVisibility: true,
      subject: { select: { code: true, name: true } },
      rules: { select: { count: true } },
      _count: { select: { questions: { where: { ruleId: null } } } },
      attempts: {
        where: { studentId },
        orderBy: { attemptNo: "asc" },
        select: {
          id: true,
          attemptNo: true,
          status: true,
          startedAt: true,
          submittedAt: true,
          submitReason: true,
        },
      },
    },
  });
  if (!exam) return null;

  const phase = examPhase(exam, now);
  const active = exam.attempts.find((a) => a.status === "IN_PROGRESS") ?? null;
  const start = canStartAttempt({
    phase,
    attemptsUsed: exam.attempts.length,
    maxAttempts: exam.maxAttempts,
    hasActiveAttempt: active !== null,
  });
  return {
    exam: {
      ...exam,
      totalMarks: decimalString(exam.totalMarks),
      passMarks: decimalString(exam.passMarks),
      negativeMarkPercent: decimalString(exam.negativeMarkPercent),
      questionsPerAttempt: exam._count.questions + exam.rules.reduce((n, r) => n + r.count, 0),
    },
    phase,
    active,
    start,
    minutesIfStartedNow: availableMinutes(now, exam.durationMinutes, exam.endsAt),
  };
}

export type StudentExamLobby = NonNullable<Awaited<ReturnType<typeof getStudentExamLobby>>>;
