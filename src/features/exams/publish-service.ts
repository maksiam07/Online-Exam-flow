import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { centsToMarks, marksToCents } from "@/lib/domain/marks";
import {
  planExam,
  type CandidateQuestion,
  type FixedSpec,
  type PublishPlan,
  type RuleSpec,
} from "@/lib/exams/publish-plan";
import { buildQuestionSnapshot } from "@/lib/exams/snapshot";
import { visibleBanksWhere } from "@/lib/questions/access";

/**
 * Publish/unpublish logic. The database client is passed in (not imported) so the same code
 * runs from the Server Action and from the seed script, and so it can run inside a transaction.
 */

type Db = PrismaClient | Prisma.TransactionClient;
type ExamRef = {
  id: string;
  subjectId: string;
  createdById: string;
  passMarks: { toString(): string };
};

export async function loadPlan(
  db: Db,
  exam: ExamRef,
): Promise<PublishPlan & { fixedCount: number }> {
  const [fixedRows, ruleRows, candidateRows] = await Promise.all([
    db.examQuestion.findMany({
      where: { examId: exam.id, ruleId: null },
      select: {
        questionId: true,
        position: true,
        marks: true,
        question: { select: { archived: true } },
      },
    }),
    db.examRule.findMany({ where: { examId: exam.id } }),
    db.question.findMany({
      where: {
        archived: false,
        bank: {
          AND: [
            { subjectId: exam.subjectId },
            visibleBanksWhere({ id: exam.createdById, role: "TEACHER" }),
          ],
        },
      },
      select: {
        id: true,
        bankId: true,
        type: true,
        difficulty: true,
        archived: true,
        topics: { select: { topicId: true } },
      },
    }),
  ]);

  const fixed: FixedSpec[] = fixedRows.map((f) => ({
    questionId: f.questionId,
    position: f.position,
    marksCents: marksToCents(f.marks),
    archived: f.question.archived,
  }));
  const rules: RuleSpec[] = ruleRows.map((r) => ({
    id: r.id,
    position: r.position,
    count: r.count,
    marksEachCents: marksToCents(r.marksEach),
    bankId: r.bankId,
    topicId: r.topicId,
    difficulty: r.difficulty,
    type: r.type,
  }));
  const candidates: CandidateQuestion[] = candidateRows.map((c) => ({
    id: c.id,
    bankId: c.bankId,
    type: c.type,
    difficulty: c.difficulty,
    archived: c.archived,
    topicIds: c.topics.map((t) => t.topicId),
  }));
  return {
    ...planExam(fixed, rules, candidates, marksToCents(exam.passMarks)),
    fixedCount: fixed.length,
  };
}

const snapshotSelect = {
  id: true,
  type: true,
  stem: true,
  explanation: true,
  difficulty: true,
  scoringMode: true,
  acceptedAnswers: true,
  caseSensitive: true,
  numericAnswer: true,
  tolerance: true,
  options: { select: { id: true, text: true, isCorrect: true, position: true } },
  topics: { select: { topic: { select: { name: true } } } },
  imageAlt: true,
  image: { select: { id: true, width: true, height: true } },
} as const;

export type PublishOutcome =
  { ok: true; totalMarks: string; questionsPerAttempt: number } | { ok: false; problems: string[] };

/**
 * Freezes the exam: materialises each random rule's pool, snapshots every question (fixed and
 * pooled) and fixes the total marks — all in one transaction.
 */
export async function publishExam(
  db: PrismaClient,
  examId: string,
  now: Date,
): Promise<PublishOutcome> {
  return db.$transaction(
    async (tx) => {
      const exam = await tx.exam.findUnique({ where: { id: examId } });
      if (!exam) return { ok: false, problems: ["This exam no longer exists."] };
      if (exam.status !== "DRAFT")
        return { ok: false, problems: ["Only draft exams can be published."] };

      const problems: string[] = [];
      if (exam.endsAt.getTime() <= now.getTime()) {
        problems.push("The exam window has already ended. Move the end time into the future.");
      }
      const plan = await loadPlan(tx, exam);
      problems.push(...plan.problems);
      if (problems.length > 0) return { ok: false, problems };

      const rules = await tx.examRule.findMany({
        where: { examId },
        select: { id: true, marksEach: true },
      });
      const poolIds = Object.values(plan.pools).flat();
      const fixedRows = await tx.examQuestion.findMany({
        where: { examId, ruleId: null },
        select: { id: true, questionId: true },
      });
      const questions = await tx.question.findMany({
        where: { id: { in: [...fixedRows.map((f) => f.questionId), ...poolIds] } },
        select: snapshotSelect,
      });
      const snapshotOf = new Map(
        questions.map((q) => [
          q.id,
          buildQuestionSnapshot({ ...q, topics: q.topics.map((t) => t.topic.name) }),
        ]),
      );

      await tx.examQuestion.deleteMany({ where: { examId, ruleId: { not: null } } });
      for (const row of fixedRows) {
        await tx.examQuestion.update({
          where: { id: row.id },
          data: {
            snapshot: snapshotOf.get(row.questionId),
            imageId: snapshotOf.get(row.questionId)?.image?.id ?? null,
          },
        });
      }
      const poolRows: Prisma.ExamQuestionCreateManyInput[] = rules.flatMap((rule) =>
        (plan.pools[rule.id] ?? []).map((questionId, position) => ({
          examId,
          questionId,
          ruleId: rule.id,
          position,
          marks: rule.marksEach,
          snapshot: snapshotOf.get(questionId),
          imageId: snapshotOf.get(questionId)?.image?.id ?? null,
        })),
      );
      if (poolRows.length > 0) await tx.examQuestion.createMany({ data: poolRows });

      const totalMarks = centsToMarks(plan.totalMarksCents);
      await tx.exam.update({
        where: { id: examId },
        data: { status: "PUBLISHED", publishedAt: now, totalMarks },
      });
      return { ok: true, totalMarks, questionsPerAttempt: plan.questionsPerAttempt };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

/** Back to draft (only possible before anyone has started): pools and snapshots are discarded. */
export async function unpublishExam(
  db: PrismaClient,
  examId: string,
): Promise<{ ok: boolean; error?: string }> {
  return db.$transaction(async (tx) => {
    const exam = await tx.exam.findUnique({
      where: { id: examId },
      select: { status: true, _count: { select: { attempts: true } } },
    });
    if (!exam || exam.status !== "PUBLISHED")
      return { ok: false, error: "Only published exams can be unpublished." };
    if (exam._count.attempts > 0)
      return { ok: false, error: "Students have already started this exam." };
    await tx.examQuestion.deleteMany({ where: { examId, ruleId: { not: null } } });
    await tx.examQuestion.updateMany({ where: { examId }, data: { snapshot: Prisma.DbNull } });
    await tx.exam.update({
      where: { id: examId },
      data: { status: "DRAFT", publishedAt: null, totalMarks: 0 },
    });
    return { ok: true };
  });
}
