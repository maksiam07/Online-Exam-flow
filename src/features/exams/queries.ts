import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { assignedToStudentWhere, ownedExamWhere } from "@/lib/exams/access";
import { examPermissions, examPhase } from "@/lib/exams/phase";
import type { Difficulty, QuestionType } from "@/lib/questions/constants";
import { visibleBanksWhere } from "@/lib/questions/access";
import { decimalString } from "@/lib/questions/persist";
import type { CurrentUser } from "@/lib/rbac/access";
import { db } from "@/lib/server/db";
import { loadPlan } from "./publish-service";

export { assignedToStudentWhere, ownedExamWhere } from "@/lib/exams/access";

export async function countAssignedStudents(examId: string): Promise<number> {
  const assignments = await db.examAssignment.findMany({
    where: { examId },
    select: { studentId: true, group: { select: { members: { select: { studentId: true } } } } },
  });
  const ids = new Set<string>();
  for (const a of assignments) {
    if (a.studentId) ids.add(a.studentId);
    a.group?.members.forEach((m) => ids.add(m.studentId));
  }
  return ids.size;
}

export async function listTeacherExams(user: CurrentUser, now: Date) {
  const exams = await db.exam.findMany({
    where: { createdById: user.id },
    orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      durationMinutes: true,
      totalMarks: true,
      subject: { select: { code: true } },
      rules: { select: { count: true } },
      _count: {
        select: { questions: { where: { ruleId: null } }, assignments: true, attempts: true },
      },
    },
  });
  return exams.map((e) => ({
    ...e,
    phase: examPhase(e, now),
    questionsPerAttempt: e._count.questions + e.rules.reduce((n, r) => n + r.count, 0),
  }));
}

export type TeacherExamListItem = Awaited<ReturnType<typeof listTeacherExams>>[number];

const settingsSelect = {
  id: true,
  title: true,
  instructions: true,
  status: true,
  durationMinutes: true,
  startsAt: true,
  endsAt: true,
  passMarks: true,
  negativeMarkPercent: true,
  shuffleQuestions: true,
  shuffleOptions: true,
  requireFullscreen: true,
  maxAttempts: true,
  resultsVisibility: true,
  reviewMode: true,
  totalMarks: true,
  publishedAt: true,
  subjectId: true,
  createdById: true,
  subject: { select: { code: true, name: true } },
} as const;

export async function getExamOverview(user: CurrentUser, examId: string, now: Date) {
  const exam = await db.exam.findFirst({
    where: ownedExamWhere(user, examId),
    select: {
      ...settingsSelect,
      _count: { select: { attempts: true, assignments: true } },
    },
  });
  if (!exam) return null;
  const [plan, assignedStudents] = await Promise.all([
    loadPlan(db, exam),
    countAssignedStudents(examId),
  ]);
  return {
    exam,
    phase: examPhase(exam, now),
    permissions: examPermissions(exam, exam._count.attempts, now),
    plan,
    assignedStudents,
  };
}

/** Everything the builder page needs, in one round of queries. */
export async function getExamBuilder(user: CurrentUser, examId: string, now: Date) {
  const exam = await db.exam.findFirst({
    where: ownedExamWhere(user, examId),
    select: { ...settingsSelect, _count: { select: { attempts: true } } },
  });
  if (!exam) return null;

  const bankWhere: Prisma.QuestionBankWhereInput = {
    AND: [{ subjectId: exam.subjectId }, visibleBanksWhere(user)],
  };
  const [fixed, rules, banks, topics, plan] = await Promise.all([
    db.examQuestion.findMany({
      where: { examId, ruleId: null },
      orderBy: { position: "asc" },
      select: {
        id: true,
        position: true,
        marks: true,
        question: {
          select: {
            id: true,
            stem: true,
            type: true,
            difficulty: true,
            defaultMarks: true,
            archived: true,
            imageId: true,
            bank: { select: { ownerId: true } },
          },
        },
      },
    }),
    db.examRule.findMany({
      where: { examId },
      orderBy: { position: "asc" },
      select: {
        id: true,
        position: true,
        count: true,
        marksEach: true,
        difficulty: true,
        type: true,
        bank: { select: { id: true, name: true } },
        topic: { select: { id: true, name: true } },
      },
    }),
    db.questionBank.findMany({
      where: bankWhere,
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.topic.findMany({
      where: { subjectId: exam.subjectId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    loadPlan(db, exam),
  ]);

  // Once published, rule pools are frozen: report their real size, not a live recount of the bank.
  if (exam.status !== "DRAFT") {
    const frozen = await db.examQuestion.groupBy({
      by: ["ruleId"],
      where: { examId, ruleId: { not: null } },
      _count: { _all: true },
    });
    plan.ruleStats = plan.ruleStats.map((s) => {
      const size = frozen.find((f) => f.ruleId === s.ruleId)?._count._all ?? 0;
      return { ...s, matching: size, poolSize: size };
    });
  }

  return {
    exam,
    phase: examPhase(exam, now),
    permissions: examPermissions(exam, exam._count.attempts, now),
    fixed: fixed.map((f) => ({
      id: f.id,
      position: f.position,
      marks: decimalString(f.marks),
      question: {
        id: f.question.id,
        stem: f.question.stem,
        type: f.question.type,
        difficulty: f.question.difficulty,
        archived: f.question.archived,
        hasImage: f.question.imageId !== null,
        defaultMarks: decimalString(f.question.defaultMarks),
        /** Only the author can change a question (questions reused from a shared bank cannot). */
        canEdit: f.question.bank.ownerId === user.id,
      },
    })),
    rules: rules.map((r) => ({
      ...r,
      marksEach: decimalString(r.marksEach),
      stat: plan.ruleStats.find((s) => s.ruleId === r.id) ?? null,
    })),
    banks,
    topics,
    plan,
  };
}

export type ExamBuilderData = NonNullable<Awaited<ReturnType<typeof getExamBuilder>>>;

/** The editable settings of an exam, as plain values for the settings form. */
export function settingsFormValues(exam: ExamBuilderData["exam"]) {
  return {
    title: exam.title,
    instructions: exam.instructions ?? "",
    durationMinutes: String(exam.durationMinutes),
    startsAt: exam.startsAt.toISOString(),
    endsAt: exam.endsAt.toISOString(),
    passMarks: decimalString(exam.passMarks),
    negativeMarkPercent: decimalString(exam.negativeMarkPercent),
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    requireFullscreen: exam.requireFullscreen,
    maxAttempts: String(exam.maxAttempts),
    resultsVisibility: exam.resultsVisibility,
    reviewMode: exam.reviewMode,
  };
}

export type CandidateFilters = {
  q?: string;
  bankId?: string;
  topicId?: string;
  type?: QuestionType;
  difficulty?: Difficulty;
  page?: number;
};

const CANDIDATE_PAGE_SIZE = 15;

/** Questions the owner may add to the exam: same subject, visible banks, not archived. */
export async function searchExamCandidates(
  user: CurrentUser,
  examId: string,
  filters: CandidateFilters,
) {
  const exam = await db.exam.findFirst({
    where: ownedExamWhere(user, examId),
    select: { subjectId: true },
  });
  if (!exam) return null;
  const and: Prisma.QuestionWhereInput[] = [
    { archived: false },
    { bank: { AND: [{ subjectId: exam.subjectId }, visibleBanksWhere(user)] } },
  ];
  if (filters.q) and.push({ stem: { contains: filters.q, mode: "insensitive" } });
  if (filters.bankId) and.push({ bankId: filters.bankId });
  if (filters.topicId) and.push({ topics: { some: { topicId: filters.topicId } } });
  if (filters.type) and.push({ type: filters.type });
  if (filters.difficulty) and.push({ difficulty: filters.difficulty });
  const where: Prisma.QuestionWhereInput = { AND: and };
  const page = Math.max(1, filters.page ?? 1);

  const [total, items, inExam] = await Promise.all([
    db.question.count({ where }),
    db.question.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * CANDIDATE_PAGE_SIZE,
      take: CANDIDATE_PAGE_SIZE,
      select: {
        id: true,
        stem: true,
        type: true,
        difficulty: true,
        defaultMarks: true,
        bank: { select: { name: true } },
        topics: { select: { topic: { select: { name: true } } } },
      },
    }),
    db.examQuestion.findMany({ where: { examId, ruleId: null }, select: { questionId: true } }),
  ]);
  const inExamIds = new Set(inExam.map((r) => r.questionId));
  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / CANDIDATE_PAGE_SIZE)),
    items: items.map((q) => ({
      id: q.id,
      stem: q.stem,
      type: q.type,
      difficulty: q.difficulty,
      marks: decimalString(q.defaultMarks),
      bank: q.bank.name,
      topics: q.topics.map((t) => t.topic.name),
      inExam: inExamIds.has(q.id),
    })),
  };
}

export type CandidatePage = NonNullable<Awaited<ReturnType<typeof searchExamCandidates>>>;

/**
 * Batches (groups) a teacher may invite: every batch. Batches are shared across classes (a
 * batch such as "CSE 52" takes many subjects), and inviting one only gives its students an exam.
 * Teachers without a class never get here: exams need a class.
 */
export function assignableGroupsWhere(): Prisma.GroupWhereInput {
  return {};
}

/** Upper bound on the student picker of the invite page; more can still be invited by email. */
const PICKER_LIMIT = 1000;

export async function getExamAssignments(user: CurrentUser, examId: string, now: Date) {
  const exam = await db.exam.findFirst({
    where: ownedExamWhere(user, examId),
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      subject: { select: { code: true } },
      _count: { select: { attempts: true } },
    },
  });
  if (!exam) return null;
  const [assignments, groups, assignedStudents, members] = await Promise.all([
    db.examAssignment.findMany({
      where: { examId },
      orderBy: { assignedAt: "asc" },
      select: {
        id: true,
        assignedAt: true,
        group: {
          select: { id: true, name: true, code: true, _count: { select: { members: true } } },
        },
        student: { select: { id: true, name: true, email: true } },
      },
    }),
    db.group.findMany({
      where: assignableGroupsWhere(),
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, _count: { select: { members: true } } },
    }),
    countAssignedStudents(examId),
    db.groupMember.findMany({
      where: { group: assignableGroupsWhere(), student: { status: "ACTIVE" } },
      orderBy: [{ student: { name: "asc" } }, { group: { code: "asc" } }],
      take: PICKER_LIMIT,
      select: {
        student: { select: { id: true, name: true, email: true } },
        group: { select: { code: true } },
      },
    }),
  ]);
  const assignedGroupIds = new Set(assignments.map((a) => a.group?.id).filter(Boolean));
  const directlyAssigned = new Set(assignments.map((a) => a.student?.id).filter(Boolean));
  // One row per student with every batch they are in, for the "pick students" list.
  const students = new Map<
    string,
    { id: string; name: string; email: string; batches: string[] }
  >();
  for (const { student, group } of members) {
    if (directlyAssigned.has(student.id)) continue;
    const row = students.get(student.id) ?? { ...student, batches: [] };
    row.batches.push(group.code);
    students.set(student.id, row);
  }
  return {
    exam,
    phase: examPhase(exam, now),
    permissions: examPermissions(exam, exam._count.attempts, now),
    assignments,
    availableGroups: groups.filter((g) => !assignedGroupIds.has(g.id)),
    pickableStudents: [...students.values()],
    assignedStudents,
  };
}

/** Published exams assigned to a student (directly or via a group), newest window first. */
export async function listStudentExams(studentId: string, now: Date) {
  const exams = await db.exam.findMany({
    where: { status: "PUBLISHED", ...assignedToStudentWhere(studentId) },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      title: true,
      instructions: true,
      startsAt: true,
      endsAt: true,
      durationMinutes: true,
      totalMarks: true,
      maxAttempts: true,
      status: true,
      subject: { select: { code: true, name: true } },
      attempts: { where: { studentId }, select: { id: true, status: true } },
    },
  });
  return exams.map(({ attempts, ...e }) => ({
    ...e,
    phase: examPhase(e, now),
    totalMarks: decimalString(e.totalMarks),
    attemptsUsed: attempts.length,
    activeAttemptId: attempts.find((a) => a.status === "IN_PROGRESS")?.id ?? null,
  }));
}

/**
 * The exam around the "write a question inside the exam" pages. With a question id, the
 * question must be one of the exam's fixed questions (and is loaded separately as a draft).
 */
export async function getExamQuestionContext(
  user: CurrentUser,
  examId: string,
  questionId: string | null,
  now: Date,
) {
  const exam = await db.exam.findFirst({
    where: ownedExamWhere(user, examId),
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      subject: { select: { code: true, name: true } },
      _count: { select: { attempts: true } },
    },
  });
  if (!exam) return null;
  if (questionId) {
    const row = await db.examQuestion.findFirst({
      where: { examId, questionId, ruleId: null },
      select: { id: true },
    });
    if (!row) return null;
  }
  return { exam, permissions: examPermissions(exam, exam._count.attempts, now) };
}
