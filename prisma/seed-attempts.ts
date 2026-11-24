/**
 * Simulated, already-finished attempts for demo exams, so a fresh deployment has results,
 * a grading queue and (in Phase 6) analytics to show. Deterministic: the same seed run gives
 * the same answers. Everything goes through the real code paths: the per-attempt layout
 * builder, response validation and the grading service.
 */
import { Prisma, type PrismaClient } from "../src/generated/prisma/client";
import { gradeAttempt, setManualGrade } from "../src/features/grading/grading-service";
import { deriveSeed, mulberry32, sample, type Rng } from "../src/lib/domain/shuffle";
import { buildAttemptLayout } from "../src/lib/exams/attempt-layout";
import { validateResponse, type StoredResponse } from "../src/lib/exams/responses";
import { parseQuestionSnapshot, type QuestionSnapshot } from "../src/lib/exams/snapshot";

const DIFFICULTY_PENALTY = { EASY: 0, MEDIUM: 0.15, HARD: 0.3 } as const;

const ESSAYS = [
  "A correlated subquery refers to columns of the outer query, so it is evaluated once per outer row, " +
    "for example SELECT name FROM employees e WHERE salary > (SELECT AVG(salary) FROM employees WHERE dept = e.dept). " +
    "It can be rewritten by joining employees to a derived table of average salary per department and comparing.",
  "Correlated subqueries depend on the outer query; non-correlated ones run once. They can often be written as joins.",
  "A subquery is a query inside another query. Joins are usually faster.",
];

const FEEDBACK = [
  "Clear explanation and a correct rewrite. Well done.",
  "Correct idea, but the example is missing the join rewrite.",
  "Too brief: explain what makes a subquery correlated and show the rewrite.",
];

/** One student's answer to one question, given their ability. */
function answerFor(q: QuestionSnapshot, ability: number, rng: Rng): StoredResponse | null {
  if (rng() < 0.06) return null; // skipped
  const knows = rng() < Math.max(0.05, ability - DIFFICULTY_PENALTY[q.difficulty]);
  const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id);
  const wrongIds = q.options.filter((o) => !o.isCorrect).map((o) => o.id);
  switch (q.type) {
    case "SINGLE_CHOICE":
    case "TRUE_FALSE":
      return {
        kind: "choice",
        optionIds: knows ? correctIds.slice(0, 1) : sample(wrongIds, 1, rng),
      };
    case "MULTIPLE_CHOICE": {
      if (knows) return { kind: "choice", optionIds: correctIds };
      // Partly right: miss one correct option, sometimes add a wrong one.
      const some = sample(correctIds, Math.max(1, correctIds.length - 1), rng);
      return {
        kind: "choice",
        optionIds: rng() < 0.5 ? [...some, ...sample(wrongIds, 1, rng)] : some,
      };
    }
    case "SHORT_ANSWER":
      return { kind: "text", text: knows ? (q.acceptedAnswers[0] ?? "") : "not sure" };
    case "NUMERIC":
      return {
        kind: "number",
        value: knows ? (q.numericAnswer ?? "0") : String(Number(q.numericAnswer ?? "0") + 1),
      };
    case "ESSAY":
      return { kind: "text", text: ESSAYS[ability > 0.75 ? 0 : ability > 0.55 ? 1 : 2]! };
  }
}

export async function simulateFinishedAttempts(
  db: PrismaClient,
  input: {
    examId: string;
    teacherId: string;
    students: Array<{ id: string; email: string; ability: number }>;
    /** How many of the essay answers the teacher has already graded. */
    gradeEssaysFor: number;
  },
): Promise<number> {
  const exam = await db.exam.findUniqueOrThrow({
    where: { id: input.examId },
    select: {
      startsAt: true,
      durationMinutes: true,
      shuffleQuestions: true,
      shuffleOptions: true,
      rules: { select: { id: true, position: true, count: true } },
      questions: { select: { id: true, ruleId: true, position: true, snapshot: true } },
    },
  });
  const snapshots = new Map(exam.questions.map((q) => [q.id, parseQuestionSnapshot(q.snapshot)]));
  const toLayout = (q: (typeof exam.questions)[number]) => {
    const snapshot = snapshots.get(q.id)!;
    return {
      examQuestionId: q.id,
      type: snapshot.type,
      optionIds: snapshot.options.map((o) => o.id),
      position: q.position,
    };
  };

  let essaysGraded = 0;
  for (const [index, student] of input.students.entries()) {
    const seed = deriveSeed(20261124, `${input.examId}:${student.email}`) % 2 ** 31;
    const rng = mulberry32(seed);
    const layout = buildAttemptLayout({
      fixed: exam.questions.filter((q) => q.ruleId === null).map(toLayout),
      rules: exam.rules.map((r) => ({
        ...r,
        pool: exam.questions.filter((q) => q.ruleId === r.id).map(toLayout),
      })),
      shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions,
      seed,
    });

    const startedAt = new Date(exam.startsAt.getTime() + (index * 37 + 5) * 60_000);
    const usedMs = Math.round((0.45 + rng() * 0.5) * exam.durationMinutes * 60_000);
    const submittedAt = new Date(startedAt.getTime() + usedMs);
    const perQuestion = Math.floor(usedMs / Math.max(1, layout.length));

    const attempt = await db.attempt.create({
      data: {
        examId: input.examId,
        studentId: student.id,
        attemptNo: 1,
        seed,
        status: "SUBMITTED",
        submitReason: "STUDENT",
        startedAt,
        deadlineAt: new Date(startedAt.getTime() + exam.durationMinutes * 60_000),
        submittedAt,
        lastSeenAt: submittedAt,
        activeLock: null,
        // A couple of students switched tabs once or twice.
        flagCount: index % 3 === 1 ? 2 : 0,
        userAgent: "Seeded demo attempt",
      },
      select: { id: true },
    });

    await db.answer.createMany({
      data: layout.map((item) => {
        const snapshot = snapshots.get(item.examQuestionId)!;
        const raw = answerFor(snapshot, student.ability, rng);
        const checked = validateResponse(
          { type: snapshot.type, optionIds: snapshot.options.map((o) => o.id) },
          raw,
        );
        if (!checked.ok) throw new Error(`Seed answer rejected: ${checked.error}`);
        return {
          attemptId: attempt.id,
          examQuestionId: item.examQuestionId,
          position: item.position,
          optionOrder: item.optionOrder,
          response: checked.value === null ? Prisma.DbNull : checked.value,
          revision: checked.value === null ? 0 : 1,
          answeredAt: checked.value === null ? null : submittedAt,
          timeSpentMs: Math.round(perQuestion * (0.5 + rng())),
        };
      }),
    });
    if (index % 3 === 1) {
      await db.proctorEvent.createMany({
        data: [
          { type: "TAB_HIDDEN" as const, awayMs: 14_000, questionPosition: 2 },
          { type: "WINDOW_BLUR" as const, awayMs: 6_500, questionPosition: 4 },
        ].map((e, i) => ({
          ...e,
          attemptId: attempt.id,
          occurredAt: new Date(startedAt.getTime() + (i + 1) * 4 * 60_000),
          receivedAt: new Date(startedAt.getTime() + (i + 1) * 4 * 60_000 + 1_000),
        })),
      });
    }

    await gradeAttempt(db, attempt.id);

    // The teacher has already marked some essays; the rest wait in the grading queue.
    const essays = await db.answer.findMany({
      where: { attemptId: attempt.id, gradingStatus: "PENDING_MANUAL" },
      select: { id: true, examQuestion: { select: { marks: true } } },
    });
    for (const essay of essays) {
      if (essaysGraded >= input.gradeEssaysFor) break;
      const quality = student.ability > 0.75 ? 0 : student.ability > 0.55 ? 1 : 2;
      const maxCents = Math.round(Number(essay.examQuestion.marks.toString()) * 100);
      await setManualGrade(db, {
        answerId: essay.id,
        teacherId: input.teacherId,
        awardedCents: Math.round((maxCents * [0.9, 0.6, 0.3][quality]!) / 50) * 50,
        feedback: FEEDBACK[quality]!,
        now: submittedAt,
      });
      essaysGraded++;
    }
  }
  return input.students.length;
}
