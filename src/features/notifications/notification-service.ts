import "server-only";
import type { NotificationType, PrismaClient } from "@/generated/prisma/client";
import { getSetting } from "@/features/settings/settings";
import { getEnv } from "@/lib/env";
import { notificationEmail } from "@/lib/email/templates";
import {
  dedupeKeys,
  examAssignedMessage,
  examStartingMessage,
  NOTIFICATION_CTA,
  resultMarkedMessage,
  resultsPublishedMessage,
  teacherSignedUpMessage,
  type NotificationMessage,
} from "@/lib/notifications/messages";
import { isResultReleased } from "@/lib/results/visibility";
import { sendEmail } from "@/lib/server/email";

/**
 * In-app notifications with an email copy. Creating is idempotent: every notice has a dedupe
 * key, so calling a producer twice (an action and the daily cron, a retry, a double click)
 * never notifies anyone twice. Emails are sent after the response (see `queueEmails`) and the
 * daily cron retries failures. The DB client is passed in so the cron and actions share code.
 */
type Db = PrismaClient;

type Draft = NotificationMessage & { userId: string; type: NotificationType; dedupeKey: string };

/** Emails that fail are retried by the cron for this long, then left as FAILED. */
const RETRY_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
/** The cron leaves fresh PENDING emails to the request that created them. */
const PENDING_GRACE_MS = 10 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;

export async function createNotifications(db: Db, drafts: readonly Draft[]): Promise<string[]> {
  if (drafts.length === 0) return [];
  const ids: string[] = [];
  for (let i = 0; i < drafts.length; i += 500) {
    const created = await db.notification.createManyAndReturn({
      data: drafts.slice(i, i + 500).map((d) => ({
        userId: d.userId,
        type: d.type,
        title: d.title.slice(0, 200),
        body: d.body.slice(0, 2000),
        link: d.link,
        dedupeKey: d.dedupeKey,
      })),
      skipDuplicates: true,
      select: { id: true },
    });
    ids.push(...created.map((c) => c.id));
  }
  return ids;
}

/** Active, verified students assigned to the exam directly or through a class. */
async function assignedStudents(db: Db, examId: string) {
  return db.user.findMany({
    where: {
      role: { name: "STUDENT" },
      status: "ACTIVE",
      emailVerifiedAt: { not: null },
      OR: [
        { assignmentsAsStudent: { some: { examId } } },
        { groupMemberships: { some: { group: { assignments: { some: { examId } } } } } },
      ],
    },
    select: { id: true },
  });
}

const EXAM_INFO = {
  id: true,
  title: true,
  status: true,
  startsAt: true,
  endsAt: true,
  durationMinutes: true,
  resultsVisibility: true,
  resultsPublishedAt: true,
  subject: { select: { code: true } },
} as const;

/** "New exam" for every assigned student of a published exam that has not closed yet. */
export async function notifyExamAssigned(db: Db, examId: string, now: Date): Promise<string[]> {
  const exam = await db.exam.findUnique({ where: { id: examId }, select: EXAM_INFO });
  if (!exam || exam.status !== "PUBLISHED" || exam.endsAt.getTime() <= now.getTime()) return [];
  const timeZone = await getSetting("app.timezone");
  const message = examAssignedMessage({ ...exam, subjectCode: exam.subject.code }, now, timeZone);
  const students = await assignedStudents(db, examId);
  return createNotifications(
    db,
    students.map((s) => ({
      ...message,
      userId: s.id,
      type: "EXAM_ASSIGNED",
      dedupeKey: dedupeKeys.examAssigned(examId, s.id),
    })),
  );
}

/**
 * "New exam" for one student who was not reachable when the exam was assigned: someone who
 * picked an already invited batch at sign-up and has just confirmed their email.
 */
export async function notifyStudentOfOpenExams(
  db: Db,
  studentId: string,
  now: Date,
): Promise<string[]> {
  const student = await db.user.findFirst({
    where: {
      id: studentId,
      role: { name: "STUDENT" },
      status: "ACTIVE",
      emailVerifiedAt: { not: null },
    },
    select: { id: true },
  });
  if (!student) return [];
  const exams = await db.exam.findMany({
    where: {
      status: "PUBLISHED",
      endsAt: { gt: now },
      assignments: {
        some: {
          OR: [{ studentId }, { group: { members: { some: { studentId } } } }],
        },
      },
    },
    select: EXAM_INFO,
  });
  if (exams.length === 0) return [];
  const timeZone = await getSetting("app.timezone");
  return createNotifications(
    db,
    exams.map((exam) => ({
      ...examAssignedMessage({ ...exam, subjectCode: exam.subject.code }, now, timeZone),
      userId: student.id,
      type: "EXAM_ASSIGNED",
      dedupeKey: dedupeKeys.examAssigned(exam.id, student.id),
    })),
  );
}

/** "New teacher" for every active admin, once a self-registered teacher confirms their email. */
export async function notifyTeacherSignedUp(db: Db, teacherId: string): Promise<string[]> {
  const teacher = await db.user.findFirst({
    where: { id: teacherId, role: { name: "TEACHER" }, emailVerifiedAt: { not: null } },
    select: { id: true, name: true, email: true },
  });
  if (!teacher) return [];
  const message = teacherSignedUpMessage(teacher);
  const admins = await db.user.findMany({
    where: { role: { name: "ADMIN" }, status: "ACTIVE" },
    select: { id: true },
  });
  return createNotifications(
    db,
    admins.map((a) => ({
      ...message,
      userId: a.id,
      type: "SYSTEM",
      dedupeKey: dedupeKeys.teacherSignedUp(teacher.id, a.id),
    })),
  );
}

/** "Results available" for every student with a finished attempt, once results are visible. */
export async function notifyResultsPublished(db: Db, examId: string, now: Date): Promise<string[]> {
  const exam = await db.exam.findUnique({ where: { id: examId }, select: EXAM_INFO });
  if (!exam || exam.status === "DRAFT" || !isResultReleased(exam, now)) return [];
  const message = resultsPublishedMessage({ ...exam, subjectCode: exam.subject.code });
  const students = await db.user.findMany({
    where: {
      status: "ACTIVE",
      attempts: { some: { examId, status: { not: "IN_PROGRESS" } } },
    },
    select: { id: true },
  });
  return createNotifications(
    db,
    students.map((s) => ({
      ...message,
      userId: s.id,
      type: "RESULT_PUBLISHED",
      dedupeKey: dedupeKeys.resultsPublished(examId, s.id),
    })),
  );
}

/**
 * "Marked" for the student once the teacher has marked every answer of an attempt, if the
 * student may already see the result (otherwise "Results available" tells them later).
 */
export async function notifyResultMarked(db: Db, attemptId: string, now: Date): Promise<string[]> {
  const attempt = await db.attempt.findUnique({
    where: { id: attemptId },
    select: {
      studentId: true,
      student: { select: { status: true } },
      result: { select: { status: true } },
      exam: { select: EXAM_INFO },
    },
  });
  if (
    !attempt ||
    attempt.result?.status !== "FINAL" ||
    attempt.student.status !== "ACTIVE" ||
    !isResultReleased(attempt.exam, now)
  ) {
    return [];
  }
  const { exam } = attempt;
  return createNotifications(db, [
    {
      ...resultMarkedMessage({ ...exam, subjectCode: exam.subject.code }, attemptId),
      userId: attempt.studentId,
      type: "RESULT_PUBLISHED",
      dedupeKey: dedupeKeys.resultMarked(attemptId),
    },
  ]);
}

/** Daily: exams opening within 24 hours, for assigned students (cron). */
export async function notifyExamsStartingSoon(db: Db, now: Date): Promise<string[]> {
  const exams = await db.exam.findMany({
    where: {
      status: "PUBLISHED",
      startsAt: { gt: now, lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) },
    },
    select: EXAM_INFO,
    take: 200,
  });
  const timeZone = await getSetting("app.timezone");
  const ids: string[] = [];
  for (const exam of exams) {
    const message = examStartingMessage({ ...exam, subjectCode: exam.subject.code }, timeZone);
    const students = await assignedStudents(db, exam.id);
    ids.push(
      ...(await createNotifications(
        db,
        students.map((s) => ({
          ...message,
          userId: s.id,
          type: "EXAM_STARTING",
          dedupeKey: dedupeKeys.examStarting(exam.id, s.id),
        })),
      )),
    );
  }
  return ids;
}

/** Daily: "results available" for exams whose results became visible when their window closed. */
export async function notifyAutomaticReleases(db: Db, now: Date): Promise<string[]> {
  const exams = await db.exam.findMany({
    where: {
      status: { in: ["PUBLISHED", "ARCHIVED"] },
      resultsVisibility: "AFTER_CLOSE",
      endsAt: { lte: now, gt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
    },
    select: { id: true },
    take: 200,
  });
  const ids: string[] = [];
  for (const exam of exams) ids.push(...(await notifyResultsPublished(db, exam.id, now)));
  return ids;
}

/**
 * Sends the email copy of the given notifications (or, without ids, of every PENDING one older
 * than a few minutes and every recent FAILED one — the cron's retry). Never throws.
 */
export async function deliverNotificationEmails(
  db: Db,
  options: { ids?: readonly string[]; now?: Date; limit?: number } = {},
): Promise<{ sent: number; failed: number; skipped: number }> {
  const now = options.now ?? new Date();
  const outcome = { sent: 0, failed: 0, skipped: 0 };
  try {
    const where = options.ids
      ? { id: { in: [...options.ids] }, emailStatus: "PENDING" as const }
      : {
          createdAt: { gt: new Date(now.getTime() - RETRY_WINDOW_MS) },
          OR: [
            {
              emailStatus: "PENDING" as const,
              createdAt: { lt: new Date(now.getTime() - PENDING_GRACE_MS) },
            },
            { emailStatus: "FAILED" as const },
          ],
        };
    const pending = await db.notification.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: options.limit ?? 500,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        link: true,
        user: { select: { email: true, name: true, status: true } },
      },
    });
    if (pending.length === 0) return outcome;

    const enabled = await getSetting("email.enabled");
    const { appUrl } = getEnv();
    for (const n of pending) {
      if (!enabled || n.user.status !== "ACTIVE") {
        await db.notification.update({
          where: { id: n.id },
          data: { emailStatus: "SKIPPED", emailError: enabled ? "account suspended" : "disabled" },
        });
        outcome.skipped++;
        continue;
      }
      const result = await sendEmail(
        n.user.email,
        notificationEmail({
          name: n.user.name,
          title: n.title,
          body: n.body,
          url: `${appUrl}${n.link ?? "/dashboard"}`,
          cta: NOTIFICATION_CTA[n.type],
        }),
      );
      await db.notification.update({
        where: { id: n.id },
        data:
          result.status === "SENT"
            ? { emailStatus: "SENT", emailSentAt: new Date(), emailError: null }
            : result.status === "SKIPPED"
              ? { emailStatus: "SKIPPED", emailError: result.reason }
              : { emailStatus: "FAILED", emailError: result.error.slice(0, MAX_ERROR_LENGTH) },
      });
      if (result.status === "SENT") outcome.sent++;
      else if (result.status === "SKIPPED") outcome.skipped++;
      else outcome.failed++;
    }
  } catch (error) {
    console.error("[notifications] email delivery failed", error);
  }
  return outcome;
}
