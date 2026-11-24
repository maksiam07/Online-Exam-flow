import "server-only";
import { finalizeExpiredAttempts } from "@/features/attempts/attempt-service";
import { ensureResults } from "@/features/grading/grading-service";
import {
  analyseItem,
  bestAttempts,
  describeScores,
  MIN_STUDENTS,
  median,
  optionCounts,
  scoreDistribution,
  topicPerformance,
  type ItemObservation,
} from "@/lib/domain/analytics";
import { isAnsweredResponse } from "@/lib/domain/grading";
import { marksToCents } from "@/lib/domain/marks";
import { readableExamWhere } from "@/lib/exams/access";
import { examPhase } from "@/lib/exams/phase";
import { parseStoredResponse } from "@/lib/exams/responses";
import { parseQuestionSnapshot } from "@/lib/exams/snapshot";
import { decimalString } from "@/lib/questions/persist";
import type { CurrentUser } from "@/lib/rbac/access";
import { db } from "@/lib/server/db";

const CHOICE_TYPES = new Set(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"]);

/** Students assigned to an exam directly or through a class. */
export function countAssignedStudents(examId: string): Promise<number> {
  return db.user.count({
    where: {
      role: { name: "STUDENT" },
      OR: [
        { assignmentsAsStudent: { some: { examId } } },
        { groupMemberships: { some: { group: { assignments: { some: { examId } } } } } },
      ],
    },
  });
}

/**
 * Class statistics and item analysis for one exam, from each student's best finished attempt.
 * Teachers see their own exams, admins every exam.
 */
export async function getExamAnalytics(user: CurrentUser, examId: string, now: Date) {
  const exam = await db.exam.findFirst({
    where: readableExamWhere(user, examId),
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      totalMarks: true,
      passMarks: true,
      subject: { select: { code: true, name: true } },
      createdBy: { select: { name: true } },
      questions: {
        select: {
          id: true,
          position: true,
          marks: true,
          snapshot: true,
          rule: { select: { position: true } },
        },
      },
    },
  });
  if (!exam) return null;
  await finalizeExpiredAttempts(db, { examId }, now);
  await ensureResults(db, { examId });

  const [results, assigned, attemptCount] = await Promise.all([
    db.result.findMany({
      where: { examId, attempt: { status: { not: "IN_PROGRESS" } } },
      take: 5000,
      select: {
        attemptId: true,
        studentId: true,
        percentage: true,
        passed: true,
        status: true,
        attempt: { select: { attemptNo: true, startedAt: true, submittedAt: true } },
      },
    }),
    countAssignedStudents(examId),
    db.attempt.count({ where: { examId } }),
  ]);

  const best = bestAttempts(
    results.map((r) => ({
      attemptId: r.attemptId,
      studentId: r.studentId,
      attemptNo: r.attempt.attemptNo,
      percentage: Number(r.percentage.toString()),
      passed: r.passed,
      provisional: r.status === "PROVISIONAL",
      durationMs:
        r.attempt.submittedAt === null
          ? null
          : r.attempt.submittedAt.getTime() - r.attempt.startedAt.getTime(),
    })),
  );
  const totals = new Map(best.map((b) => [b.studentId, b.percentage]));
  const studentOf = new Map(best.map((b) => [b.attemptId, b.studentId]));

  const answers =
    best.length === 0
      ? []
      : await db.answer.findMany({
          where: { attemptId: { in: best.map((b) => b.attemptId) } },
          select: {
            attemptId: true,
            examQuestionId: true,
            response: true,
            gradingStatus: true,
            awardedMarks: true,
            timeSpentMs: true,
          },
        });

  const questionById = new Map(exam.questions.map((q) => [q.id, q]));
  const byQuestion = new Map<string, ItemObservation[]>();
  for (const a of answers) {
    const response = parseStoredResponse(a.response);
    const question = questionById.get(a.examQuestionId);
    if (!question) continue;
    const pending = a.gradingStatus === "PENDING_MANUAL" || a.gradingStatus === "UNGRADED";
    const list = byQuestion.get(a.examQuestionId) ?? [];
    list.push({
      studentId: studentOf.get(a.attemptId)!,
      awardedCents: pending ? null : marksToCents(a.awardedMarks ?? 0),
      marksCents: marksToCents(question.marks),
      answered: isAnsweredResponse(response),
      timeSpentMs: a.timeSpentMs,
      selectedOptionIds: response?.kind === "choice" ? response.optionIds : undefined,
    });
    byQuestion.set(a.examQuestionId, list);
  }

  // Fixed questions in exam order, then each random rule's pool.
  const ordered = [...exam.questions].sort((a, b) => {
    const ra = a.rule?.position ?? -1;
    const rb = b.rule?.position ?? -1;
    return ra - rb || a.position - b.position;
  });
  let fixedNo = 0;
  const items = ordered.map((q) => {
    const snapshot = parseQuestionSnapshot(q.snapshot);
    const observations = byQuestion.get(q.id) ?? [];
    const label = q.rule ? `R${q.rule.position + 1}` : `Q${++fixedNo}`;
    return {
      examQuestionId: q.id,
      label,
      source: q.rule
        ? ({ kind: "RULE", rule: q.rule.position + 1 } as const)
        : ({ kind: "FIXED" } as const),
      type: snapshot.type,
      stem: snapshot.stem,
      authorDifficulty: snapshot.difficulty,
      topics: snapshot.topics,
      marks: decimalString(q.marks),
      stats: analyseItem(observations, totals),
      options: CHOICE_TYPES.has(snapshot.type)
        ? optionCounts(
            observations,
            snapshot.options.map((o) => o.id),
          ).map((count, i) => ({
            text: snapshot.options[i]!.text,
            correct: snapshot.options[i]!.isCorrect,
            count: count.count,
            share: count.share,
          }))
        : null,
    };
  });

  const percentages = best.map((b) => b.percentage);
  const durations = best.map((b) => b.durationMs).filter((d): d is number => d !== null);
  const totalMarks = decimalString(exam.totalMarks);
  const passMarks = decimalString(exam.passMarks);

  return {
    exam: {
      id: exam.id,
      title: exam.title,
      status: exam.status,
      subject: exam.subject,
      teacher: exam.createdBy.name,
      totalMarks,
      passMarks,
      passPercent:
        Number(totalMarks) > 0
          ? Math.round((Number(passMarks) / Number(totalMarks)) * 1000) / 10
          : 0,
    },
    phase: examPhase(exam, now),
    participation: { assigned, finished: best.length, attempts: attemptCount },
    stats: describeScores(percentages),
    passRate:
      best.length === 0
        ? null
        : Math.round((best.filter((b) => b.passed).length / best.length) * 1000) / 10,
    provisional: best.filter((b) => b.provisional).length,
    distribution: scoreDistribution(percentages),
    medianDurationMs: median(durations),
    items,
    topics: topicPerformance(
      items.map((item) => ({
        topics: item.topics,
        observations: byQuestion.get(item.examQuestionId) ?? [],
      })),
    ),
    minStudents: MIN_STUDENTS,
  };
}

export type ExamAnalytics = NonNullable<Awaited<ReturnType<typeof getExamAnalytics>>>;
export type AnalyticsItem = ExamAnalytics["items"][number];
