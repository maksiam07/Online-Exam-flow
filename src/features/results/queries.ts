import "server-only";
import { finalizeExpiredAttempts } from "@/features/attempts/attempt-service";
import { ensureResults, gradeAttemptSafely } from "@/features/grading/grading-service";
import { assignedToStudentWhere, readableExamWhere } from "@/lib/exams/access";
import { examPhase } from "@/lib/exams/phase";
import { parseStoredResponse } from "@/lib/exams/responses";
import { toQuestionImageView } from "@/lib/images/question-image-view";
import { toAnswerPhotoView } from "@/lib/images/answer-photo-view";
import { parseQuestionSnapshot } from "@/lib/exams/snapshot";
import { decimalString } from "@/lib/questions/persist";
import type { CurrentUser } from "@/lib/rbac/access";
import { countOutcomes } from "@/lib/results/outcome";
import { toReviewItem } from "@/lib/results/review";
import {
  automaticReleaseAt,
  canReleaseResults,
  canWithdrawResults,
  isExamWindowOver,
  isResultReleased,
  reviewAccess,
} from "@/lib/results/visibility";
import { db } from "@/lib/server/db";

type DecimalLike = { toString(): string };

const RESULT_SELECT = {
  score: true,
  maxScore: true,
  percentage: true,
  passed: true,
  status: true,
  correctCount: true,
  incorrectCount: true,
  unansweredCount: true,
} as const;

function resultView(result: {
  score: DecimalLike;
  maxScore: DecimalLike;
  percentage: DecimalLike;
  passed: boolean;
  status: "PROVISIONAL" | "FINAL";
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
}) {
  return {
    score: decimalString(result.score),
    maxScore: decimalString(result.maxScore),
    percentage: decimalString(result.percentage),
    passed: result.passed,
    status: result.status,
    correctCount: result.correctCount,
    incorrectCount: result.incorrectCount,
    unansweredCount: result.unansweredCount,
  };
}

export type ResultView = ReturnType<typeof resultView>;

/** Answer photos as shown on result and grading pages (no bytes: they load by id). */
const PHOTO_SELECT = { id: true, width: true, height: true } as const;

// ─────────────────────────────── Students ───────────────────────────────

/** A student's finished attempts. Scores are included only once the exam's results are released. */
export async function listStudentResults(studentId: string, now: Date) {
  await finalizeExpiredAttempts(db, { studentId }, now);
  await ensureResults(db, { studentId });
  const attempts = await db.attempt.findMany({
    where: { studentId, status: { not: "IN_PROGRESS" } },
    orderBy: [{ submittedAt: "desc" }, { attemptNo: "desc" }],
    take: 200,
    select: {
      id: true,
      attemptNo: true,
      status: true,
      submittedAt: true,
      exam: {
        select: {
          id: true,
          title: true,
          endsAt: true,
          resultsVisibility: true,
          resultsPublishedAt: true,
          subject: { select: { code: true } },
        },
      },
      result: { select: RESULT_SELECT },
    },
  });
  return attempts.map((a) => {
    const released = isResultReleased(a.exam, now);
    return {
      id: a.id,
      attemptNo: a.attemptNo,
      status: a.status,
      submittedAt: a.submittedAt,
      exam: { id: a.exam.id, title: a.exam.title, subjectCode: a.exam.subject.code },
      released,
      availableAt: automaticReleaseAt(a.exam, now),
      result: released && a.result ? resultView(a.result) : null,
    };
  });
}

export type StudentResultRow = Awaited<ReturnType<typeof listStudentResults>>[number];

/** Scores per attempt for the exam lobby (only when released). */
export async function getLobbyScores(studentId: string, examId: string, now: Date) {
  await ensureResults(db, { studentId, examId });
  const exam = await db.exam.findFirst({
    where: { id: examId, ...assignedToStudentWhere(studentId) },
    select: {
      endsAt: true,
      resultsVisibility: true,
      resultsPublishedAt: true,
      attempts: {
        where: { studentId, status: { not: "IN_PROGRESS" } },
        select: { id: true, result: { select: RESULT_SELECT } },
      },
    },
  });
  if (!exam)
    return { released: false, availableAt: null, byAttempt: new Map<string, ResultView>() };
  const released = isResultReleased(exam, now);
  const byAttempt = new Map<string, ResultView>();
  if (released) {
    for (const a of exam.attempts) if (a.result) byAttempt.set(a.id, resultView(a.result));
  }
  return { released, availableAt: automaticReleaseAt(exam, now), byAttempt };
}

/** One attempt's result page for its student, filtered by the exam's release and review policy. */
export async function getStudentResult(studentId: string, attemptId: string, now: Date) {
  const head = await db.attempt.findFirst({
    where: { id: attemptId, studentId },
    select: { id: true, examId: true, status: true },
  });
  if (!head) return null;
  if (head.status === "IN_PROGRESS") {
    await finalizeExpiredAttempts(db, { examId: head.examId, studentId }, now);
  }

  let attempt = await loadStudentAttempt(attemptId);
  if (attempt.status !== "IN_PROGRESS" && !attempt.result) {
    await gradeAttemptSafely(db, attemptId);
    attempt = await loadStudentAttempt(attemptId);
  }
  const { exam } = attempt;
  const released = isResultReleased(exam, now);
  const access = reviewAccess({
    released,
    reviewMode: exam.reviewMode,
    windowOver: isExamWindowOver(exam, now),
  });

  const reviewed = attempt.answers.map((a) =>
    toReviewItem(
      parseQuestionSnapshot(a.examQuestion.snapshot),
      { ...a, awardedMarks: a.awardedMarks === null ? null : decimalString(a.awardedMarks) },
      decimalString(a.examQuestion.marks),
      { answerKey: access.answerKey },
    ),
  );
  const showScore = access.score && attempt.result !== null;

  return {
    attempt: {
      id: attempt.id,
      attemptNo: attempt.attemptNo,
      status: attempt.status,
      submitReason: attempt.submitReason,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
    },
    exam: {
      id: exam.id,
      title: exam.title,
      subject: exam.subject,
      passMarks: decimalString(exam.passMarks),
      reviewMode: exam.reviewMode,
      endsAt: exam.endsAt,
    },
    released,
    availableAt: automaticReleaseAt(exam, now),
    access,
    result: showScore && attempt.result ? resultView(attempt.result) : null,
    /** Outcome per question, with the score only (no answers are revealed by counting). */
    counts: showScore ? countOutcomes(reviewed.map((item) => item.outcome)) : null,
    items: access.responses ? reviewed : [],
  };
}

function loadStudentAttempt(attemptId: string) {
  return db.attempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: {
      id: true,
      attemptNo: true,
      status: true,
      submitReason: true,
      startedAt: true,
      submittedAt: true,
      result: { select: RESULT_SELECT },
      exam: {
        select: {
          id: true,
          title: true,
          endsAt: true,
          passMarks: true,
          resultsVisibility: true,
          resultsPublishedAt: true,
          reviewMode: true,
          subject: { select: { code: true, name: true } },
        },
      },
      answers: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          optionOrder: true,
          response: true,
          gradingStatus: true,
          awardedMarks: true,
          feedback: true,
          photos: { orderBy: { createdAt: "asc" }, select: PHOTO_SELECT },
          examQuestion: { select: { marks: true, snapshot: true } },
        },
      },
    },
  });
}

export type StudentResult = NonNullable<Awaited<ReturnType<typeof getStudentResult>>>;

// ─────────────────────────────── Teachers ───────────────────────────────

/** Every attempt of one of the teacher's exams, with scores, integrity flags and grading state. */
export async function getExamResults(user: CurrentUser, examId: string, now: Date) {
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
      resultsVisibility: true,
      resultsPublishedAt: true,
      reviewMode: true,
      subject: { select: { code: true, name: true } },
    },
  });
  if (!exam) return null;
  await finalizeExpiredAttempts(db, { examId }, now);
  await ensureResults(db, { examId });

  const attempts = await db.attempt.findMany({
    where: { examId },
    orderBy: [{ student: { name: "asc" } }, { attemptNo: "asc" }],
    take: 2000,
    select: {
      id: true,
      attemptNo: true,
      status: true,
      submitReason: true,
      startedAt: true,
      submittedAt: true,
      flagCount: true,
      student: { select: { id: true, name: true, email: true } },
      result: { select: RESULT_SELECT },
      _count: { select: { answers: { where: { gradingStatus: "PENDING_MANUAL" } } } },
    },
  });

  const rows = attempts.map((a) => ({
    id: a.id,
    attemptNo: a.attemptNo,
    status: a.status,
    submitReason: a.submitReason,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt,
    flagCount: a.flagCount,
    student: a.student,
    pendingAnswers: a._count.answers,
    result: a.result ? resultView(a.result) : null,
  }));

  // Class figures use each student's best fully marked attempt. A student whose attempts all
  // still wait for the teacher is counted as waiting, not as 0%.
  const finished = new Set<string>();
  const best = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    if (!row.result) continue;
    finished.add(row.student.id);
    if (row.result.status !== "FINAL") continue;
    const current = best.get(row.student.id);
    if (!current?.result || Number(row.result.percentage) > Number(current.result.percentage)) {
      best.set(row.student.id, row);
    }
  }
  const bestRows = [...best.values()];
  const average =
    bestRows.length === 0
      ? null
      : bestRows.reduce((sum, r) => sum + Number(r.result!.percentage), 0) / bestRows.length;

  return {
    exam: {
      ...exam,
      totalMarks: decimalString(exam.totalMarks),
      passMarks: decimalString(exam.passMarks),
    },
    phase: examPhase(exam, now),
    release: {
      released: isResultReleased(exam, now),
      canRelease: exam.status !== "DRAFT" && canReleaseResults(exam, now),
      canWithdraw: canWithdrawResults(exam, now),
      automaticAt: automaticReleaseAt(exam, now),
    },
    rows,
    summary: {
      attempts: rows.length,
      inProgress: rows.filter((r) => r.status === "IN_PROGRESS").length,
      studentsFinished: finished.size,
      waitingForMarking: finished.size - bestRows.length,
      averagePercent: average === null ? null : Math.round(average * 10) / 10,
      passRate:
        bestRows.length === 0
          ? null
          : Math.round((bestRows.filter((r) => r.result!.passed).length / bestRows.length) * 1000) /
            10,
      pendingAnswers: rows.reduce((n, r) => n + r.pendingAnswers, 0),
      flaggedAttempts: rows.filter((r) => r.flagCount > 0).length,
    },
  };
}

export type ExamResults = NonNullable<Awaited<ReturnType<typeof getExamResults>>>;

/** Full review of one attempt for the exam's teacher: answer key, time spent, integrity events. */
export async function getAttemptReviewForTeacher(
  user: CurrentUser,
  examId: string,
  attemptId: string,
  now: Date,
) {
  const exists = await db.attempt.findFirst({
    where: { id: attemptId, exam: readableExamWhere(user, examId) },
    select: { id: true, status: true },
  });
  if (!exists) return null;
  if (exists.status === "IN_PROGRESS") await finalizeExpiredAttempts(db, { examId }, now);
  await ensureResults(db, { examId });

  const attempt = await db.attempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: {
      id: true,
      attemptNo: true,
      status: true,
      submitReason: true,
      startedAt: true,
      submittedAt: true,
      deadlineAt: true,
      flagCount: true,
      userAgent: true,
      student: { select: { id: true, name: true, email: true } },
      exam: { select: { id: true, title: true, passMarks: true } },
      result: { select: RESULT_SELECT },
      proctorEvents: {
        orderBy: { receivedAt: "asc" },
        take: 200,
        select: { id: true, type: true, receivedAt: true, awayMs: true, questionPosition: true },
      },
      answers: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          optionOrder: true,
          response: true,
          flagged: true,
          timeSpentMs: true,
          gradingStatus: true,
          awardedMarks: true,
          feedback: true,
          gradedAt: true,
          gradedBy: { select: { name: true } },
          photos: { orderBy: { createdAt: "asc" }, select: PHOTO_SELECT },
          examQuestion: { select: { marks: true, snapshot: true } },
        },
      },
    },
  });

  return {
    attempt: {
      id: attempt.id,
      attemptNo: attempt.attemptNo,
      status: attempt.status,
      submitReason: attempt.submitReason,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      deadlineAt: attempt.deadlineAt,
      flagCount: attempt.flagCount,
      userAgent: attempt.userAgent,
    },
    student: attempt.student,
    exam: {
      id: attempt.exam.id,
      title: attempt.exam.title,
      passMarks: decimalString(attempt.exam.passMarks),
    },
    result: attempt.result ? resultView(attempt.result) : null,
    events: attempt.proctorEvents,
    items: attempt.answers.map((a) => ({
      ...toReviewItem(
        parseQuestionSnapshot(a.examQuestion.snapshot),
        { ...a, awardedMarks: a.awardedMarks === null ? null : decimalString(a.awardedMarks) },
        decimalString(a.examQuestion.marks),
        { answerKey: true },
      ),
      gradingStatus: a.gradingStatus,
      flagged: a.flagged,
      timeSpentMs: a.timeSpentMs,
      gradedAt: a.gradedAt,
      gradedBy: a.gradedBy?.name ?? null,
    })),
  };
}

export type TeacherAttemptReview = NonNullable<
  Awaited<ReturnType<typeof getAttemptReviewForTeacher>>
>;

/** Essays (and anything else) waiting for the teacher, oldest submission first. */
export async function getGradingQueue(user: CurrentUser, examId: string | null, take = 20) {
  const where = {
    gradingStatus: "PENDING_MANUAL" as const,
    attempt: {
      status: { not: "IN_PROGRESS" as const },
      exam: { createdById: user.role === "TEACHER" ? user.id : "__nobody__" },
    },
  };
  const [byExam, total, items] = await Promise.all([
    db.exam.findMany({
      where: {
        createdById: user.role === "TEACHER" ? user.id : "__nobody__",
        attempts: { some: { answers: { some: { gradingStatus: "PENDING_MANUAL" } } } },
      },
      orderBy: { endsAt: "desc" },
      select: { id: true, title: true },
    }),
    db.answer.count({
      where: examId ? { ...where, attempt: { ...where.attempt, examId } } : where,
    }),
    db.answer.findMany({
      where: examId ? { ...where, attempt: { ...where.attempt, examId } } : where,
      orderBy: [{ attempt: { submittedAt: "asc" } }, { position: "asc" }],
      take,
      select: {
        id: true,
        position: true,
        response: true,
        feedback: true,
        attempt: {
          select: {
            id: true,
            attemptNo: true,
            submittedAt: true,
            student: { select: { name: true, email: true } },
            exam: { select: { id: true, title: true } },
          },
        },
        examQuestion: { select: { marks: true, snapshot: true } },
        photos: { orderBy: { createdAt: "asc" }, select: PHOTO_SELECT },
      },
    }),
  ]);
  const counts = await Promise.all(
    byExam.map((e) =>
      db.answer.count({ where: { ...where, attempt: { ...where.attempt, examId: e.id } } }),
    ),
  );

  return {
    total,
    exams: byExam.map((e, i) => ({ ...e, pending: counts[i] ?? 0 })),
    items: items.map((a) => {
      const snapshot = parseQuestionSnapshot(a.examQuestion.snapshot);
      const response = parseStoredResponse(a.response);
      return {
        answerId: a.id,
        position: a.position,
        attempt: a.attempt,
        question: {
          type: snapshot.type,
          stem: snapshot.stem,
          image: toQuestionImageView(snapshot.image),
          /** Teachers write the marking guidance in the explanation field. */
          guidance: snapshot.explanation,
          marks: decimalString(a.examQuestion.marks),
        },
        responseText:
          response?.kind === "text"
            ? response.text
            : response?.kind === "number"
              ? response.value
              : null,
        photos: a.photos.map(toAnswerPhotoView),
        feedback: a.feedback,
      };
    }),
  };
}

export type GradingQueue = Awaited<ReturnType<typeof getGradingQueue>>;

/** Count for the teacher dashboard and navigation. */
export async function countPendingGrading(user: CurrentUser): Promise<number> {
  return db.answer.count({
    where: {
      gradingStatus: "PENDING_MANUAL",
      attempt: {
        status: { not: "IN_PROGRESS" },
        exam: { createdById: user.role === "TEACHER" ? user.id : "__nobody__" },
      },
    },
  });
}
