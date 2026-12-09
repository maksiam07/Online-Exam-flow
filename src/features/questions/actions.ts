"use server";

import type { Prisma } from "@/generated/prisma/client";
import { canAttachImage } from "@/features/questions/image-service";
import { canManageBank, visibleBanksWhere } from "@/lib/questions/access";
import { toQuestionRecord } from "@/lib/questions/persist";
import { authorizeRequest } from "@/lib/rbac/guards";
import type { CurrentUser } from "@/lib/rbac/access";
import { failure, parseInput, success, type ActionResult } from "@/lib/server/action-result";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { getRequestContext } from "@/lib/server/request-context";
import {
  bankInputSchema,
  questionInputSchema,
  topicInputSchema,
  type BankInputRaw,
  type QuestionInput,
} from "@/lib/validation/question";

const NOT_FOUND = "That item no longer exists or you do not have access to it.";
const PICTURE_NOT_YOURS = "Upload the picture again: it could not be found for your account.";

async function authorizeTeacher(): Promise<
  { ok: true; user: CurrentUser } | { ok: false; result: ActionResult<never> }
> {
  const authz = await authorizeRequest({ permission: "question:write" });
  return authz.ok ? { ok: true, user: authz.user } : { ok: false, result: failure(authz.error) };
}

async function teachesSubject(teacherId: string, subjectId: string): Promise<boolean> {
  const row = await db.subjectTeacher.findUnique({
    where: { subjectId_teacherId: { subjectId, teacherId } },
    select: { subjectId: true },
  });
  return row !== null;
}

async function logAudit(
  user: CurrentUser,
  action: Parameters<typeof audit>[0]["action"],
  entityType: string,
  entityId: string,
  metadata?: Prisma.InputJsonValue,
) {
  const { ip, userAgent } = await getRequestContext();
  await audit({ actorId: user.id, action, entityType, entityId, metadata, ip, userAgent });
}

// ─────────────────────────────── Banks ───────────────────────────────

export async function createBankAction(input: BankInputRaw): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(bankInputSchema, input);
  if (!parsed.ok) return parsed.result;
  const data = parsed.data;

  if (!(await teachesSubject(auth.user.id, data.subjectId))) {
    return failure("Please correct the highlighted fields.", {
      subjectId: ["You do not teach this subject"],
    });
  }
  const bank = await db.questionBank.create({
    data: { ...data, description: data.description ?? null, ownerId: auth.user.id },
    select: { id: true },
  });
  await logAudit(auth.user, "bank.create", "QuestionBank", bank.id, { name: data.name });
  return success({ id: bank.id }, "Question bank created.");
}

export async function updateBankAction(bankId: string, input: BankInputRaw): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(bankInputSchema, input);
  if (!parsed.ok) return parsed.result;

  const bank = await db.questionBank.findUnique({
    where: { id: bankId },
    select: { ownerId: true, subjectId: true, _count: { select: { questions: true } } },
  });
  if (!bank || !canManageBank(auth.user, bank)) return failure(NOT_FOUND);
  // Topics belong to a subject, so a bank that already has questions cannot change subject.
  if (bank.subjectId !== parsed.data.subjectId && bank._count.questions > 0) {
    return failure("Please correct the highlighted fields.", {
      subjectId: ["The subject cannot change once the bank has questions"],
    });
  }
  if (!(await teachesSubject(auth.user.id, parsed.data.subjectId))) {
    return failure("Please correct the highlighted fields.", {
      subjectId: ["You do not teach this subject"],
    });
  }
  await db.questionBank.update({
    where: { id: bankId },
    data: { ...parsed.data, description: parsed.data.description ?? null },
  });
  await logAudit(auth.user, "bank.update", "QuestionBank", bankId, {
    visibility: parsed.data.visibility,
  });
  return success(null, "Question bank saved.");
}

export async function deleteBankAction(bankId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const bank = await db.questionBank.findUnique({
    where: { id: bankId },
    select: { ownerId: true, name: true, _count: { select: { questions: true, examRules: true } } },
  });
  if (!bank || !canManageBank(auth.user, bank)) return failure(NOT_FOUND);
  if (bank._count.questions > 0 || bank._count.examRules > 0) {
    return failure("Only empty banks can be deleted. Delete or archive its questions first.");
  }
  await db.questionBank.delete({ where: { id: bankId } });
  await logAudit(auth.user, "bank.delete", "QuestionBank", bankId, { name: bank.name });
  return success(null, "Question bank deleted.");
}

// ─────────────────────────────── Topics ───────────────────────────────

export async function createTopicAction(input: {
  subjectId: string;
  name: string;
}): Promise<ActionResult<{ id: string; name: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(topicInputSchema, input);
  if (!parsed.ok) return parsed.result;
  const { subjectId, name } = parsed.data;
  if (!(await teachesSubject(auth.user.id, subjectId)))
    return failure("You do not teach this subject.");

  const existing = await db.topic.findFirst({
    where: { subjectId, name: { equals: name, mode: "insensitive" } },
    select: { id: true, name: true },
  });
  if (existing) return success(existing, "That topic already exists — selected it.");
  const topic = await db.topic.create({
    data: { subjectId, name },
    select: { id: true, name: true },
  });
  await logAudit(auth.user, "topic.create", "Topic", topic.id, { name, subjectId });
  return success(topic, `Topic "${topic.name}" added.`);
}

// ────────────────────────────── Questions ──────────────────────────────

/** Bank must be owned by the user, and every topic must belong to the bank's subject. */
async function checkQuestionTargets(
  user: CurrentUser,
  input: QuestionInput,
): Promise<ActionResult<never> | null> {
  const bank = await db.questionBank.findUnique({
    where: { id: input.bankId },
    select: { ownerId: true, subjectId: true },
  });
  if (!bank || !canManageBank(user, bank)) {
    return failure("Please correct the highlighted fields.", {
      bankId: ["Choose one of your own banks"],
    });
  }
  const topicIds = [...new Set(input.topicIds)];
  if (topicIds.length > 0) {
    const valid = await db.topic.count({
      where: { id: { in: topicIds }, subjectId: bank.subjectId },
    });
    if (valid !== topicIds.length) {
      return failure("Please correct the highlighted fields.", {
        topicIds: ["Topics must belong to the bank's subject"],
      });
    }
  }
  return null;
}

export async function createQuestionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(questionInputSchema, input);
  if (!parsed.ok) return parsed.result;
  const problem = await checkQuestionTargets(auth.user, parsed.data);
  if (problem) return problem;
  if (parsed.data.imageId && !(await canAttachImage(auth.user.id, parsed.data.imageId, null))) {
    return failure(PICTURE_NOT_YOURS);
  }

  const { record, options } = toQuestionRecord(parsed.data);
  const question = await db.question.create({
    data: {
      ...record,
      bankId: parsed.data.bankId,
      authorId: auth.user.id,
      options: {
        create: options.map(({ text, isCorrect, position }) => ({ text, isCorrect, position })),
      },
      topics: { create: [...new Set(parsed.data.topicIds)].map((topicId) => ({ topicId })) },
    },
    select: { id: true },
  });
  await logAudit(auth.user, "question.create", "Question", question.id, { type: record.type });
  return success({ id: question.id }, "Question created.");
}

export async function updateQuestionAction(
  questionId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(questionInputSchema, input);
  if (!parsed.ok) return parsed.result;

  const existing = await db.question.findUnique({
    where: { id: questionId },
    select: {
      bank: { select: { ownerId: true } },
      options: { select: { id: true } },
      imageId: true,
    },
  });
  if (!existing || !canManageBank(auth.user, existing.bank)) return failure(NOT_FOUND);
  const problem = await checkQuestionTargets(auth.user, parsed.data);
  if (problem) return problem;
  if (
    parsed.data.imageId &&
    !(await canAttachImage(auth.user.id, parsed.data.imageId, existing.imageId))
  ) {
    return failure(PICTURE_NOT_YOURS);
  }

  const { record, options } = toQuestionRecord(parsed.data);
  const existingOptionIds = new Set(existing.options.map((o) => o.id));
  // Keep ids of options that survive the edit (stable references); create new ones; delete the rest.
  const kept = options.filter((o) => o.id && existingOptionIds.has(o.id));
  const created = options.filter((o) => !o.id || !existingOptionIds.has(o.id));
  const keptIds = new Set(kept.map((o) => o.id));

  await db.$transaction([
    db.option.deleteMany({
      where: { questionId, id: { notIn: [...keptIds].filter((id): id is string => !!id) } },
    }),
    ...kept.map((o) =>
      db.option.update({
        where: { id: o.id },
        data: { text: o.text, isCorrect: o.isCorrect, position: o.position },
      }),
    ),
    db.option.createMany({
      data: created.map((o) => ({
        questionId,
        text: o.text,
        isCorrect: o.isCorrect,
        position: o.position,
      })),
    }),
    db.questionTopic.deleteMany({ where: { questionId } }),
    db.questionTopic.createMany({
      data: [...new Set(parsed.data.topicIds)].map((topicId) => ({ questionId, topicId })),
    }),
    db.question.update({
      where: { id: questionId },
      data: { ...record, bankId: parsed.data.bankId },
    }),
  ]);
  await logAudit(auth.user, "question.update", "Question", questionId, { type: record.type });
  return success({ id: questionId }, "Question saved.");
}

/** Questions already used in an exam are archived instead of deleted, preserving history. */
export async function deleteQuestionAction(
  questionId: string,
): Promise<ActionResult<{ archived: boolean }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const question = await db.question.findUnique({
    where: { id: questionId },
    select: { bank: { select: { ownerId: true } }, _count: { select: { examQuestions: true } } },
  });
  if (!question || !canManageBank(auth.user, question.bank)) return failure(NOT_FOUND);

  if (question._count.examQuestions > 0) {
    await db.question.update({ where: { id: questionId }, data: { archived: true } });
    await logAudit(auth.user, "question.archive", "Question", questionId, {
      reason: "used-in-exam",
    });
    return success(
      { archived: true },
      "This question is used in an exam, so it was archived instead of deleted.",
    );
  }
  await db.question.delete({ where: { id: questionId } });
  await logAudit(auth.user, "question.delete", "Question", questionId);
  return success({ archived: false }, "Question deleted.");
}

export async function setQuestionArchivedAction(
  questionId: string,
  archived: boolean,
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const question = await db.question.findUnique({
    where: { id: questionId },
    select: { bank: { select: { ownerId: true } } },
  });
  if (!question || !canManageBank(auth.user, question.bank)) return failure(NOT_FOUND);
  await db.question.update({ where: { id: questionId }, data: { archived } });
  await logAudit(
    auth.user,
    archived ? "question.archive" : "question.restore",
    "Question",
    questionId,
  );
  return success(null, archived ? "Question archived." : "Question restored.");
}

/** Copies a visible question (own or shared) into one of the user's banks of the same subject. */
export async function duplicateQuestionAction(
  questionId: string,
  targetBankId: string,
): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;

  const [source, target] = await Promise.all([
    db.question.findFirst({
      where: { id: questionId, bank: visibleBanksWhere(auth.user) },
      include: {
        options: true,
        topics: true,
        bank: { select: { subjectId: true, ownerId: true } },
      },
    }),
    db.questionBank.findUnique({
      where: { id: targetBankId },
      select: { ownerId: true, subjectId: true },
    }),
  ]);
  if (!source) return failure(NOT_FOUND);
  if (!target || !canManageBank(auth.user, target)) return failure("Choose one of your own banks.");
  if (target.subjectId !== source.bank.subjectId) {
    return failure("Questions can only be copied into a bank of the same subject.");
  }

  const copy = await db.question.create({
    data: {
      bankId: targetBankId,
      authorId: auth.user.id,
      type: source.type,
      stem: source.bankId === targetBankId ? `${source.stem} (copy)` : source.stem,
      explanation: source.explanation,
      difficulty: source.difficulty,
      defaultMarks: source.defaultMarks,
      scoringMode: source.scoringMode,
      acceptedAnswers: source.acceptedAnswers,
      caseSensitive: source.caseSensitive,
      numericAnswer: source.numericAnswer,
      tolerance: source.tolerance,
      imageId: source.imageId,
      imageAlt: source.imageAlt,
      options: {
        create: source.options.map(({ text, isCorrect, position }) => ({
          text,
          isCorrect,
          position,
        })),
      },
      topics: { create: source.topics.map(({ topicId }) => ({ topicId })) },
    },
    select: { id: true },
  });
  await logAudit(auth.user, "question.duplicate", "Question", copy.id, { sourceId: questionId });
  return success({ id: copy.id }, "Question copied.");
}
