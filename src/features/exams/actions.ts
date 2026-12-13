"use server";

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { examPermissions, limitedLockViolations, type ExamPermissions } from "@/lib/exams/phase";
import { marksToCents } from "@/lib/domain/marks";
import { parseEmailList } from "@/lib/groups/emails";
import { visibleBanksWhere } from "@/lib/questions/access";
import { DIFFICULTIES, QUESTION_TYPES } from "@/lib/questions/constants";
import type { CurrentUser } from "@/lib/rbac/access";
import { authorizeRequest } from "@/lib/rbac/guards";
import { failure, parseInput, success, type ActionResult } from "@/lib/server/action-result";
import { audit, type AuditAction } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { getRequestContext } from "@/lib/server/request-context";
import {
  createExamSchema,
  examIdListSchema,
  examRuleSchema,
  examRuleUpdateSchema,
  examSettingsSchema,
  type CreateExamInput,
  type ExamRuleInput,
  type ExamSettings,
  type ExamSettingsInput,
} from "@/lib/validation/exam";
import { marksSchema } from "@/lib/validation/question";
import { notifyExamAssigned } from "@/features/notifications/notification-service";
import { createQuestionAction, updateQuestionAction } from "@/features/questions/actions";
import { notifyAfterResponse } from "@/features/notifications/queue";
import { publishExam, unpublishExam } from "./publish-service";
import {
  assignableGroupsWhere,
  ownedExamWhere,
  searchExamCandidates,
  type CandidatePage,
} from "./queries";

const NOT_FOUND = "This exam no longer exists or you do not have access to it.";
const LOCKED =
  "Published exams are locked. Unpublish it first (possible only before anyone has started).";

type Authorized = { ok: true; user: CurrentUser } | { ok: false; result: ActionResult<never> };

async function authorizeTeacher(): Promise<Authorized> {
  const authz = await authorizeRequest({ permission: "exam:write" });
  return authz.ok ? { ok: true, user: authz.user } : { ok: false, result: failure(authz.error) };
}

async function log(
  user: CurrentUser,
  action: AuditAction,
  examId: string,
  metadata?: Prisma.InputJsonValue,
) {
  const { ip, userAgent } = await getRequestContext();
  await audit({
    actorId: user.id,
    action,
    entityType: "Exam",
    entityId: examId,
    metadata,
    ip,
    userAgent,
  });
}

/** Loads an exam the user owns, with what they are currently allowed to do with it. */
async function loadOwnedExam(user: CurrentUser, examId: string) {
  const exam = await db.exam.findFirst({
    where: ownedExamWhere(user, examId),
    include: { _count: { select: { attempts: true } } },
  });
  if (!exam) return null;
  const now = new Date();
  const permissions: ExamPermissions = examPermissions(exam, exam._count.attempts, now);
  return { exam, now, permissions };
}

function toSettings(
  exam: NonNullable<Awaited<ReturnType<typeof loadOwnedExam>>>["exam"],
): ExamSettings {
  return {
    title: exam.title,
    instructions: exam.instructions ?? undefined,
    durationMinutes: exam.durationMinutes,
    startsAt: exam.startsAt,
    endsAt: exam.endsAt,
    passMarks: Number(exam.passMarks.toString()),
    negativeMarkPercent: Number(exam.negativeMarkPercent.toString()),
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    requireFullscreen: exam.requireFullscreen,
    maxAttempts: exam.maxAttempts,
    resultsVisibility: exam.resultsVisibility,
    reviewMode: exam.reviewMode,
  };
}

function settingsData(s: ExamSettings) {
  return {
    title: s.title,
    instructions: s.instructions ?? null,
    durationMinutes: s.durationMinutes,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    passMarks: String(s.passMarks),
    negativeMarkPercent: String(s.negativeMarkPercent),
    shuffleQuestions: s.shuffleQuestions,
    shuffleOptions: s.shuffleOptions,
    requireFullscreen: s.requireFullscreen,
    maxAttempts: s.maxAttempts,
    resultsVisibility: s.resultsVisibility,
    reviewMode: s.reviewMode,
  };
}

// ───────────────────────────── Create / settings ─────────────────────────────

export async function createExamAction(
  input: CreateExamInput,
): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(createExamSchema, input);
  if (!parsed.ok) return parsed.result;
  const { subjectId, ...settings } = parsed.data;

  const teaches = await db.subjectTeacher.findUnique({
    where: { subjectId_teacherId: { subjectId, teacherId: auth.user.id } },
  });
  if (!teaches) {
    return failure("Please correct the highlighted fields.", {
      subjectId: ["You do not teach this subject"],
    });
  }
  const exam = await db.exam.create({
    data: { ...settingsData(settings), subjectId, createdById: auth.user.id, status: "DRAFT" },
    select: { id: true },
  });
  await log(auth.user, "exam.create", exam.id, { title: settings.title });
  return success({ id: exam.id }, "Draft exam created. Now add questions.");
}

export async function updateExamSettingsAction(
  examId: string,
  input: ExamSettingsInput,
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  const { exam, now, permissions } = owned;
  if (permissions.settingsLock === "all")
    return failure("Archived exams cannot be edited. Unarchive it first.");

  const parsed = parseInput(examSettingsSchema, input);
  if (!parsed.ok) return parsed.result;
  const next = parsed.data;

  if (permissions.settingsLock === "limited") {
    const problems = limitedLockViolations(toSettings(exam), next);
    if (problems.length > 0) return failure(problems.join(" "));
  }
  if (exam.status === "PUBLISHED") {
    if (next.endsAt.getTime() <= now.getTime() && next.endsAt.getTime() !== exam.endsAt.getTime()) {
      return failure("Please correct the highlighted fields.", {
        endsAt: ["The end time must be in the future"],
      });
    }
    if (marksToCents(next.passMarks) > marksToCents(exam.totalMarks)) {
      return failure("Please correct the highlighted fields.", {
        passMarks: [`Cannot exceed the exam's total of ${exam.totalMarks.toString()} marks`],
      });
    }
  }

  await db.exam.update({ where: { id: examId }, data: settingsData(next) });
  await log(auth.user, "exam.update", examId, { status: exam.status });
  return success(null, "Settings saved.");
}

export async function deleteExamAction(examId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canDelete) return failure("Only draft exams can be deleted.");
  await db.exam.delete({ where: { id: examId } });
  await log(auth.user, "exam.delete", examId, { title: owned.exam.title });
  return success(null, "Exam deleted.");
}

// ───────────────────────────── Fixed questions ─────────────────────────────

export async function addExamQuestionsAction(
  examId: string,
  questionIds: string[],
): Promise<ActionResult<{ added: number }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const ids = examIdListSchema.safeParse(questionIds);
  if (!ids.success) return failure("Select between 1 and 200 questions.");
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canEditQuestions) return failure(LOCKED);

  const [questions, existing, last] = await Promise.all([
    db.question.findMany({
      where: {
        id: { in: ids.data },
        archived: false,
        bank: { AND: [{ subjectId: owned.exam.subjectId }, visibleBanksWhere(auth.user)] },
      },
      select: { id: true, defaultMarks: true },
    }),
    db.examQuestion.findMany({
      where: { examId, questionId: { in: ids.data } },
      select: { questionId: true },
    }),
    db.examQuestion.aggregate({ where: { examId, ruleId: null }, _max: { position: true } }),
  ]);
  const already = new Set(existing.map((e) => e.questionId));
  // Keep the order the teacher selected them in.
  const toAdd = ids.data
    .map((id) => questions.find((q) => q.id === id))
    .filter((q): q is (typeof questions)[number] => !!q && !already.has(q.id));
  if (toAdd.length === 0)
    return failure("Those questions are already in the exam or are not available.");

  const start = (last._max.position ?? -1) + 1;
  await db.examQuestion.createMany({
    data: toAdd.map((q, i) => ({
      examId,
      questionId: q.id,
      position: start + i,
      marks: q.defaultMarks,
    })),
  });
  await log(auth.user, "exam.content_change", examId, { added: toAdd.length });
  return success(
    { added: toAdd.length },
    `Added ${toAdd.length} question${toAdd.length === 1 ? "" : "s"}.`,
  );
}

// ─────────────────────── Questions written inside the exam ───────────────────────

/** The private bank that holds the questions a teacher writes inside exams of one class. */
const EXAM_BANK_NAME = "Exam questions";

async function examQuestionBank(teacherId: string, subjectId: string): Promise<string> {
  const existing = await db.questionBank.findFirst({
    where: { ownerId: teacherId, subjectId, name: EXAM_BANK_NAME },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (existing) return existing.id;
  const bank = await db.questionBank.create({
    data: {
      ownerId: teacherId,
      subjectId,
      name: EXAM_BANK_NAME,
      description: "Questions written inside exams. Created automatically.",
      visibility: "PRIVATE",
    },
    select: { id: true },
  });
  return bank.id;
}

/**
 * Writes a question directly inside a draft exam (the simple flow: no separate question bank).
 * `questionId = null` creates the question (in the teacher's automatic bank) and appends it as a
 * fixed question; otherwise it edits a fixed question of this exam and copies its marks over.
 * Validation, picture ownership and auditing are those of the question actions.
 */
export async function saveExamQuestionAction(
  examId: string,
  questionId: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canEditQuestions) return failure(LOCKED);
  const fields = typeof input === "object" && input !== null ? { ...input } : {};

  if (questionId === null) {
    const bankId = await examQuestionBank(auth.user.id, owned.exam.subjectId);
    const created = await createQuestionAction({ ...fields, bankId, topicIds: [] });
    if (!created.ok) return created;
    const [question, last] = await Promise.all([
      db.question.findUniqueOrThrow({
        where: { id: created.data.id },
        select: { defaultMarks: true },
      }),
      db.examQuestion.aggregate({ where: { examId, ruleId: null }, _max: { position: true } }),
    ]);
    await db.examQuestion.create({
      data: {
        examId,
        questionId: created.data.id,
        position: (last._max.position ?? -1) + 1,
        marks: question.defaultMarks,
      },
    });
    await log(auth.user, "exam.content_change", examId, { added: 1 });
    return success({ id: created.data.id }, "Question added to the exam.");
  }

  const row = await db.examQuestion.findFirst({
    where: { examId, questionId, ruleId: null },
    select: { id: true },
  });
  if (!row) return failure(NOT_FOUND);
  const updated = await updateQuestionAction(questionId, fields);
  if (!updated.ok) return updated;
  const question = await db.question.findUniqueOrThrow({
    where: { id: questionId },
    select: { defaultMarks: true },
  });
  await db.examQuestion.update({ where: { id: row.id }, data: { marks: question.defaultMarks } });
  await log(auth.user, "exam.content_change", examId, { edited: questionId });
  return success({ id: questionId }, "Question saved.");
}

/** Resolves a fixed exam question the user owns, on an exam whose questions are editable. */
async function loadEditableExamQuestion(user: CurrentUser, examQuestionId: string) {
  const row = await db.examQuestion.findUnique({
    where: { id: examQuestionId },
    select: { id: true, examId: true, position: true, ruleId: true },
  });
  if (!row || row.ruleId !== null) return { ok: false, error: NOT_FOUND } as const;
  const owned = await loadOwnedExam(user, row.examId);
  if (!owned) return { ok: false, error: NOT_FOUND } as const;
  if (!owned.permissions.canEditQuestions) return { ok: false, error: LOCKED } as const;
  return { ok: true, row } as const;
}

export async function updateExamQuestionMarksAction(
  examQuestionId: string,
  marks: string,
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = marksSchema.safeParse(marks);
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Invalid marks");
  const loaded = await loadEditableExamQuestion(auth.user, examQuestionId);
  if (!loaded.ok) return failure(loaded.error);
  await db.examQuestion.update({
    where: { id: examQuestionId },
    data: { marks: String(parsed.data) },
  });
  await log(auth.user, "exam.content_change", loaded.row.examId, { marks: String(parsed.data) });
  return success(null, "Marks updated.");
}

export async function moveExamQuestionAction(
  examQuestionId: string,
  direction: "up" | "down",
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const loaded = await loadEditableExamQuestion(auth.user, examQuestionId);
  if (!loaded.ok) return failure(loaded.error);
  const { row } = loaded;
  const neighbour = await db.examQuestion.findFirst({
    where: {
      examId: row.examId,
      ruleId: null,
      position: direction === "up" ? { lt: row.position } : { gt: row.position },
    },
    orderBy: { position: direction === "up" ? "desc" : "asc" },
    select: { id: true, position: true },
  });
  if (!neighbour) return success(null);
  await db.$transaction([
    db.examQuestion.update({ where: { id: row.id }, data: { position: neighbour.position } }),
    db.examQuestion.update({ where: { id: neighbour.id }, data: { position: row.position } }),
  ]);
  return success(null);
}

export async function removeExamQuestionAction(examQuestionId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const loaded = await loadEditableExamQuestion(auth.user, examQuestionId);
  if (!loaded.ok) return failure(loaded.error);
  await db.$transaction([
    db.examQuestion.delete({ where: { id: examQuestionId } }),
    db.examQuestion.updateMany({
      where: { examId: loaded.row.examId, ruleId: null, position: { gt: loaded.row.position } },
      data: { position: { decrement: 1 } },
    }),
  ]);
  await log(auth.user, "exam.content_change", loaded.row.examId, { removed: 1 });
  return success(null, "Question removed from the exam.");
}

const candidateFiltersSchema = z.object({
  q: z.string().trim().max(200).optional(),
  bankId: z.string().max(64).optional(),
  topicId: z.string().max(64).optional(),
  type: z.enum(QUESTION_TYPES).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  page: z.number().int().min(1).max(1000).optional(),
});

/** Read-only search used by the "Add questions" picker. */
export async function searchExamCandidatesAction(
  examId: string,
  filters: z.input<typeof candidateFiltersSchema>,
): Promise<ActionResult<CandidatePage>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = candidateFiltersSchema.safeParse(
    Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== "" && v !== undefined)),
  );
  if (!parsed.success) return failure("Invalid filters.");
  const page = await searchExamCandidates(auth.user, examId, parsed.data);
  return page ? success(page) : failure(NOT_FOUND);
}

// ───────────────────────────── Random rules ─────────────────────────────

async function checkRuleFilters(
  user: CurrentUser,
  subjectId: string,
  bankId?: string,
  topicId?: string,
) {
  if (bankId) {
    const bank = await db.questionBank.findFirst({
      where: { id: bankId, AND: [{ subjectId }, visibleBanksWhere(user)] },
      select: { id: true },
    });
    if (!bank)
      return failure("Please correct the highlighted fields.", {
        bankId: ["Choose a bank of this subject"],
      });
  }
  if (topicId) {
    const topic = await db.topic.findFirst({
      where: { id: topicId, subjectId },
      select: { id: true },
    });
    if (!topic)
      return failure("Please correct the highlighted fields.", {
        topicId: ["Choose a topic of this subject"],
      });
  }
  return null;
}

export async function addExamRuleAction(
  examId: string,
  input: ExamRuleInput,
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(examRuleSchema, input);
  if (!parsed.ok) return parsed.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canEditQuestions) return failure(LOCKED);
  const rule = parsed.data;
  const problem = await checkRuleFilters(
    auth.user,
    owned.exam.subjectId,
    rule.bankId,
    rule.topicId,
  );
  if (problem) return problem;

  const position = await db.examRule.count({ where: { examId } });
  await db.examRule.create({
    data: {
      examId,
      position,
      count: rule.count,
      marksEach: String(rule.marksEach),
      bankId: rule.bankId ?? null,
      topicId: rule.topicId ?? null,
      difficulty: rule.difficulty ?? null,
      type: rule.type ?? null,
    },
  });
  await log(auth.user, "exam.content_change", examId, { ruleAdded: rule.count });
  return success(null, "Random rule added.");
}

async function loadEditableRule(user: CurrentUser, ruleId: string) {
  const rule = await db.examRule.findUnique({
    where: { id: ruleId },
    select: { id: true, examId: true, position: true },
  });
  if (!rule) return { ok: false, error: NOT_FOUND } as const;
  const owned = await loadOwnedExam(user, rule.examId);
  if (!owned) return { ok: false, error: NOT_FOUND } as const;
  if (!owned.permissions.canEditQuestions) return { ok: false, error: LOCKED } as const;
  return { ok: true, rule } as const;
}

export async function updateExamRuleAction(
  ruleId: string,
  input: { count: string | number; marksEach: string | number },
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(examRuleUpdateSchema, input);
  if (!parsed.ok) return parsed.result;
  const loaded = await loadEditableRule(auth.user, ruleId);
  if (!loaded.ok) return failure(loaded.error);
  await db.examRule.update({
    where: { id: ruleId },
    data: { count: parsed.data.count, marksEach: String(parsed.data.marksEach) },
  });
  await log(auth.user, "exam.content_change", loaded.rule.examId, { ruleUpdated: ruleId });
  return success(null, "Rule updated.");
}

export async function removeExamRuleAction(ruleId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const loaded = await loadEditableRule(auth.user, ruleId);
  if (!loaded.ok) return failure(loaded.error);
  await db.$transaction([
    db.examRule.delete({ where: { id: ruleId } }),
    db.examRule.updateMany({
      where: { examId: loaded.rule.examId, position: { gt: loaded.rule.position } },
      data: { position: { decrement: 1 } },
    }),
  ]);
  await log(auth.user, "exam.content_change", loaded.rule.examId, { ruleRemoved: ruleId });
  return success(null, "Rule removed.");
}

// ───────────────────────────── Lifecycle ─────────────────────────────

export async function publishExamAction(examId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canPublish) return failure("Only draft exams can be published.");

  const outcome = await publishExam(db, examId, owned.now);
  if (!outcome.ok) {
    return {
      ok: false,
      error: "The exam cannot be published yet.",
      fieldErrors: { _form: outcome.problems },
    };
  }
  await log(auth.user, "exam.publish", examId, { totalMarks: outcome.totalMarks });
  notifyAfterResponse("exam assigned", (now) => notifyExamAssigned(db, examId, now));
  return success(
    null,
    `Published. Each attempt has ${outcome.questionsPerAttempt} questions worth ${outcome.totalMarks} marks.`,
  );
}

export async function unpublishExamAction(examId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canUnpublish)
    return failure("This exam can no longer be unpublished: students have started it.");
  const result = await unpublishExam(db, examId);
  if (!result.ok) return failure(result.error ?? "Could not unpublish.");
  await log(auth.user, "exam.unpublish", examId);
  return success(null, "The exam is a draft again and can be edited.");
}

export async function setExamArchivedAction(
  examId: string,
  archived: boolean,
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (archived && !owned.permissions.canArchive)
    return failure("Only closed exams can be archived.");
  if (!archived && !owned.permissions.canUnarchive) return failure("This exam is not archived.");
  await db.exam.update({
    where: { id: examId },
    data: { status: archived ? "ARCHIVED" : "PUBLISHED" },
  });
  await log(auth.user, archived ? "exam.archive" : "exam.unarchive", examId);
  return success(null, archived ? "Exam archived." : "Exam restored.");
}

// ───────────────────────────── Assignment ─────────────────────────────

export async function assignGroupsAction(
  examId: string,
  groupIds: string[],
): Promise<ActionResult<{ added: number }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const ids = examIdListSchema.safeParse(groupIds);
  if (!ids.success) return failure("Choose at least one batch.");
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canAssign) return failure("This exam can no longer be assigned.");

  const groups = await db.group.findMany({
    where: { id: { in: ids.data }, ...assignableGroupsWhere() },
    select: { id: true },
  });
  if (groups.length === 0) return failure("Those batches are not available to you.");
  const { count } = await db.examAssignment.createMany({
    data: groups.map((g) => ({ examId, groupId: g.id, assignedById: auth.user.id })),
    skipDuplicates: true,
  });
  await log(auth.user, "exam.assign", examId, { groups: groups.map((g) => g.id) });
  if (count > 0) {
    notifyAfterResponse("exam assigned", (now) => notifyExamAssigned(db, examId, now));
  }
  return success(
    { added: count },
    count === 0 ? "Already assigned." : `Invited ${count} batch${count === 1 ? "" : "es"}.`,
  );
}

/** Creates direct assignments (skipping existing ones) and notifies the students afterwards. */
async function inviteStudents(user: CurrentUser, examId: string, studentIds: string[]) {
  const { count } = await db.examAssignment.createMany({
    data: studentIds.map((studentId) => ({ examId, studentId, assignedById: user.id })),
    skipDuplicates: true,
  });
  if (count > 0) {
    await log(user, "exam.assign", examId, { students: count });
    notifyAfterResponse("exam assigned", (now) => notifyExamAssigned(db, examId, now));
  }
  return count;
}

/** Invites students the teacher ticked in the "pick students" list. */
export async function assignStudentsAction(
  examId: string,
  studentIds: string[],
): Promise<ActionResult<{ added: number }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const ids = examIdListSchema.safeParse(studentIds);
  if (!ids.success) return failure("Tick between 1 and 200 students.");
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canAssign) return failure("This exam can no longer be assigned.");

  const students = await db.user.findMany({
    where: { id: { in: ids.data }, role: { name: "STUDENT" }, status: "ACTIVE" },
    select: { id: true },
  });
  if (students.length === 0) return failure("Those students are not available.");
  const count = await inviteStudents(
    auth.user,
    examId,
    students.map((s) => s.id),
  );
  return success(
    { added: count },
    count === 0 ? "Already invited." : `Invited ${count} student${count === 1 ? "" : "s"}.`,
  );
}

export async function assignStudentsByEmailAction(
  examId: string,
  emailsText: string,
): Promise<ActionResult<{ added: number; notFound: string[]; invalid: string[] }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const owned = await loadOwnedExam(auth.user, examId);
  if (!owned) return failure(NOT_FOUND);
  if (!owned.permissions.canAssign) return failure("This exam can no longer be assigned.");

  const { emails, invalid } = parseEmailList(emailsText, 300);
  if (emails.length === 0)
    return failure(
      invalid.length
        ? `Not valid email addresses: ${invalid.join(", ")}`
        : "Enter at least one email.",
    );
  const students = await db.user.findMany({
    where: { email: { in: emails }, role: { name: "STUDENT" }, status: "ACTIVE" },
    select: { id: true, email: true },
  });
  const found = new Set(students.map((s) => s.email));
  const notFound = emails.filter((e) => !found.has(e));
  const count = await inviteStudents(
    auth.user,
    examId,
    students.map((s) => s.id),
  );
  const parts = [`Assigned ${count} student${count === 1 ? "" : "s"}.`];
  if (notFound.length) parts.push(`No active student account for: ${notFound.join(", ")}.`);
  if (invalid.length) parts.push(`Not valid email addresses (skipped): ${invalid.join(", ")}.`);
  return success({ added: count, notFound, invalid }, parts.join(" "));
}

export async function removeAssignmentAction(assignmentId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const assignment = await db.examAssignment.findUnique({
    where: { id: assignmentId },
    select: { examId: true },
  });
  if (!assignment) return failure(NOT_FOUND);
  const owned = await loadOwnedExam(auth.user, assignment.examId);
  if (!owned) return failure(NOT_FOUND);
  if (owned.exam.status === "ARCHIVED") return failure("Archived exams cannot be changed.");
  await db.examAssignment.delete({ where: { id: assignmentId } });
  await log(auth.user, "exam.unassign", assignment.examId, { assignmentId });
  return success(null, "Assignment removed. Attempts already made are kept.");
}
