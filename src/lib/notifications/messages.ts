import { formatReadable, formatSortable } from "@/lib/datetime-zone";

/**
 * Notification texts and de-duplication keys. Pure, so wording and "send each notice once"
 * rules are unit-tested. The same title and body are shown in the app and used in the email.
 */

export type NotificationMessage = { title: string; body: string; link: string };

export type NotificationKind = "EXAM_ASSIGNED" | "EXAM_STARTING" | "RESULT_PUBLISHED" | "SYSTEM";

export const dedupeKeys = {
  examAssigned: (examId: string, userId: string) => `exam-assigned:${examId}:${userId}`,
  examStarting: (examId: string, userId: string) => `exam-starting:${examId}:${userId}`,
  resultsPublished: (examId: string, userId: string) => `result-published:${examId}:${userId}`,
  resultMarked: (attemptId: string) => `result-marked:${attemptId}`,
  teacherSignedUp: (teacherId: string, adminId: string) => `teacher-signup:${teacherId}:${adminId}`,
};

/** Label of the email button for each kind. */
export const NOTIFICATION_CTA: Record<NotificationKind, string> = {
  EXAM_ASSIGNED: "Open the exam",
  EXAM_STARTING: "Open the exam",
  RESULT_PUBLISHED: "See your result",
  SYSTEM: "Open ExamFlow",
};

type ExamInfo = {
  id: string;
  title: string;
  subjectCode: string;
  startsAt: Date;
  endsAt: Date;
  durationMinutes: number;
};

function minutes(n: number): string {
  return n === 1 ? "1 minute" : `${n} minutes`;
}

export function examAssignedMessage(
  exam: ExamInfo,
  now: Date,
  timeZone: string,
): NotificationMessage {
  const window =
    now.getTime() >= exam.startsAt.getTime()
      ? `It is open now, until ${formatReadable(exam.endsAt, timeZone)}.`
      : `It opens ${formatReadable(exam.startsAt, timeZone)} and closes ${formatReadable(exam.endsAt, timeZone)}.`;
  return {
    title: `New exam: ${exam.title}`,
    body: `${exam.subjectCode} · ${minutes(exam.durationMinutes)} once you start.\n${window}`,
    link: `/student/exams/${exam.id}`,
  };
}

export function examStartingMessage(exam: ExamInfo, timeZone: string): NotificationMessage {
  return {
    title: `Starting soon: ${exam.title}`,
    body: `${exam.subjectCode} · opens ${formatReadable(exam.startsAt, timeZone)} and closes ${formatReadable(exam.endsAt, timeZone)}.\nYou will have ${minutes(exam.durationMinutes)} once you start.`,
    link: `/student/exams/${exam.id}`,
  };
}

export function resultsPublishedMessage(exam: {
  id: string;
  title: string;
  subjectCode: string;
}): NotificationMessage {
  return {
    title: `Results available: ${exam.title}`,
    body: `Your result for ${exam.title} (${exam.subjectCode}) is ready to view.`,
    link: `/student/exams/${exam.id}`,
  };
}

/** The teacher finished marking an attempt whose result the student may already see. */
export function resultMarkedMessage(
  exam: { title: string; subjectCode: string },
  attemptId: string,
): NotificationMessage {
  return {
    title: `Marked: ${exam.title}`,
    body: `Your teacher finished marking ${exam.title} (${exam.subjectCode}). Your final result is ready to view.`,
    link: `/student/results/${attemptId}`,
  };
}

/** Tells admins a self-registered teacher is waiting for classes (they can do nothing before). */
export function teacherSignedUpMessage(teacher: {
  id: string;
  name: string;
  email: string;
}): NotificationMessage {
  return {
    title: `New teacher: ${teacher.name}`,
    body: `${teacher.name} (${teacher.email}) signed up as a teacher. Tick the classes they teach; until then they cannot create exams or see students.`,
    link: `/admin/users/${teacher.id}`,
  };
}

/** The calendar day in the system timezone, e.g. for grouping a daily run in logs. */
export function dayKey(now: Date, timeZone: string): string {
  return formatSortable(now, timeZone).slice(0, 10);
}

/** Exams starting within the next `hours` hours (and not yet started). */
export function startsWithin(exam: { startsAt: Date }, now: Date, hours = 24): boolean {
  const delta = exam.startsAt.getTime() - now.getTime();
  return delta > 0 && delta <= hours * 60 * 60 * 1000;
}
