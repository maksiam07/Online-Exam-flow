import "server-only";
import { toQuestionImageView } from "@/lib/images/question-image-view";
import type { CurrentUser } from "@/lib/rbac/access";
import { canManageBank, visibleBanksWhere } from "@/lib/questions/access";
import { QUESTION_PAGE_SIZE, questionWhere, type QuestionFilters } from "@/lib/questions/filters";
import { decimalString, trueFalseAnswerOf } from "@/lib/questions/persist";
import { db } from "@/lib/server/db";
import type { QuestionDraft } from "./draft";

/** Subjects a teacher teaches, with their topics (for bank and topic pickers). */
export async function getTaughtSubjects(teacherId: string) {
  const rows = await db.subjectTeacher.findMany({
    where: { teacherId, subject: { archived: false } },
    orderBy: { subject: { code: "asc" } },
    select: {
      subject: {
        select: {
          id: true,
          code: true,
          name: true,
          topics: { orderBy: { name: "asc" }, select: { id: true, name: true } },
        },
      },
    },
  });
  return rows.map((r) => r.subject);
}

export type TaughtSubject = Awaited<ReturnType<typeof getTaughtSubjects>>[number];

export async function listBanks(user: CurrentUser) {
  const banks = await db.questionBank.findMany({
    where: visibleBanksWhere(user),
    orderBy: [{ subject: { code: "asc" } }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      visibility: true,
      ownerId: true,
      updatedAt: true,
      owner: { select: { name: true } },
      subject: { select: { id: true, code: true, name: true } },
      _count: { select: { questions: { where: { archived: false } } } },
    },
  });
  return banks.map((b) => ({ ...b, isMine: b.ownerId === user.id }));
}

/** Banks the teacher owns — the only valid targets for creating, importing or copying questions. */
export async function getOwnBanks(teacherId: string) {
  return db.questionBank.findMany({
    where: { ownerId: teacherId },
    orderBy: [{ subject: { code: "asc" } }, { name: "asc" }],
    select: { id: true, name: true, subjectId: true, subject: { select: { code: true } } },
  });
}

export type OwnBank = Awaited<ReturnType<typeof getOwnBanks>>[number];

export async function getBankForManage(user: CurrentUser, bankId: string) {
  const bank = await db.questionBank.findUnique({
    where: { id: bankId },
    select: {
      id: true,
      name: true,
      description: true,
      visibility: true,
      ownerId: true,
      subjectId: true,
      subject: { select: { code: true, name: true } },
      _count: { select: { questions: true } },
    },
  });
  if (!bank || !canManageBank(user, bank)) return null;
  return bank;
}

export async function listQuestions(user: CurrentUser, filters: QuestionFilters) {
  const where = questionWhere(user, filters);
  const [total, items] = await Promise.all([
    db.question.count({ where }),
    db.question.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (filters.page - 1) * QUESTION_PAGE_SIZE,
      take: QUESTION_PAGE_SIZE,
      select: {
        id: true,
        type: true,
        stem: true,
        difficulty: true,
        defaultMarks: true,
        archived: true,
        updatedAt: true,
        bank: {
          select: {
            id: true,
            name: true,
            ownerId: true,
            subjectId: true,
            owner: { select: { name: true } },
          },
        },
        topics: { select: { topic: { select: { id: true, name: true } } } },
      },
    }),
  ]);
  return {
    total,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil(total / QUESTION_PAGE_SIZE)),
    items: items.map((q) => ({
      ...q,
      marks: decimalString(q.defaultMarks),
      isMine: q.bank.ownerId === user.id,
      topics: q.topics.map((t) => t.topic),
    })),
  };
}

export type QuestionListItem = Awaited<ReturnType<typeof listQuestions>>["items"][number];

/** Filter dropdown data: visible banks and topics of the subjects those banks belong to. */
export async function getQuestionFilterOptions(user: CurrentUser) {
  const banks = await db.questionBank.findMany({
    where: visibleBanksWhere(user),
    orderBy: { name: "asc" },
    select: { id: true, name: true, subjectId: true, subject: { select: { code: true } } },
  });
  const subjectIds = [...new Set(banks.map((b) => b.subjectId))];
  const topics = await db.topic.findMany({
    where: { subjectId: { in: subjectIds } },
    orderBy: [{ subject: { code: "asc" } }, { name: "asc" }],
    select: { id: true, name: true, subject: { select: { code: true } } },
  });
  return { banks, topics };
}

/** Full question for the read-only detail page, or null if the user may not see it. */
export async function getQuestionDetail(user: CurrentUser, questionId: string) {
  const question = await db.question.findFirst({
    where: { id: questionId, bank: visibleBanksWhere(user) },
    select: {
      id: true,
      type: true,
      stem: true,
      explanation: true,
      difficulty: true,
      defaultMarks: true,
      scoringMode: true,
      acceptedAnswers: true,
      caseSensitive: true,
      numericAnswer: true,
      tolerance: true,
      archived: true,
      createdAt: true,
      updatedAt: true,
      imageAlt: true,
      image: { select: { id: true, width: true, height: true } },
      author: { select: { name: true } },
      bank: {
        select: {
          id: true,
          name: true,
          ownerId: true,
          subjectId: true,
          visibility: true,
          subject: { select: { code: true, name: true } },
        },
      },
      options: {
        orderBy: { position: "asc" },
        select: { id: true, text: true, isCorrect: true, position: true },
      },
      topics: { select: { topic: { select: { id: true, name: true } } } },
      _count: { select: { examQuestions: true } },
    },
  });
  if (!question) return null;
  return {
    ...question,
    marks: decimalString(question.defaultMarks),
    canEdit: canManageBank(user, question.bank),
    topics: question.topics.map((t) => t.topic),
    imageView: toQuestionImageView(
      question.image ? { ...question.image, alt: question.imageAlt ?? "" } : null,
    ),
  };
}

export type QuestionDetail = NonNullable<Awaited<ReturnType<typeof getQuestionDetail>>>;

/** Editor draft for a question the user owns, or null. */
export async function getQuestionDraft(
  user: CurrentUser,
  questionId: string,
): Promise<QuestionDraft | null> {
  const q = await db.question.findFirst({
    where: { id: questionId, bank: { ownerId: user.id } },
    select: {
      bankId: true,
      type: true,
      stem: true,
      explanation: true,
      difficulty: true,
      defaultMarks: true,
      scoringMode: true,
      acceptedAnswers: true,
      caseSensitive: true,
      numericAnswer: true,
      tolerance: true,
      imageId: true,
      imageAlt: true,
      options: {
        orderBy: { position: "asc" },
        select: { id: true, text: true, isCorrect: true, position: true },
      },
      topics: { select: { topicId: true } },
    },
  });
  if (!q || user.role !== "TEACHER") return null;
  const isChoice = q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE";
  return {
    bankId: q.bankId,
    type: q.type,
    stem: q.stem,
    explanation: q.explanation ?? "",
    difficulty: q.difficulty,
    marks: decimalString(q.defaultMarks),
    topicIds: q.topics.map((t) => t.topicId),
    options: isChoice
      ? q.options.map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect }))
      : [
          { text: "", isCorrect: true },
          { text: "", isCorrect: false },
        ],
    scoringMode: q.scoringMode,
    trueFalseAnswer:
      q.type === "TRUE_FALSE" ? (String(trueFalseAnswerOf(q.options)) as "true" | "false") : "true",
    acceptedAnswersText: q.acceptedAnswers.join("\n"),
    caseSensitive: q.caseSensitive,
    numericAnswer: decimalString(q.numericAnswer),
    tolerance: q.tolerance === null ? "0" : decimalString(q.tolerance),
    imageId: q.imageId ?? "",
    imageAlt: q.imageAlt ?? "",
  };
}
