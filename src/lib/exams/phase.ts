import type { ExamStatus } from "@/generated/prisma/enums";
import { marksToCents } from "@/lib/domain/marks";
import type { ExamSettings } from "@/lib/validation/exam";

/**
 * An exam's stored status is DRAFT | PUBLISHED | ARCHIVED. Whether a published exam is
 * upcoming, open or closed is *derived* from its window, so it can never be stale.
 */
export type ExamPhase = "DRAFT" | "SCHEDULED" | "OPEN" | "CLOSED" | "ARCHIVED";

export const EXAM_PHASE_LABEL: Record<ExamPhase, string> = {
  DRAFT: "Draft",
  SCHEDULED: "Scheduled",
  OPEN: "Open",
  CLOSED: "Closed",
  ARCHIVED: "Archived",
};

type ExamTimes = { status: ExamStatus; startsAt: Date; endsAt: Date };

export function examPhase(exam: ExamTimes, now: Date): ExamPhase {
  if (exam.status === "DRAFT") return "DRAFT";
  if (exam.status === "ARCHIVED") return "ARCHIVED";
  if (now.getTime() < exam.startsAt.getTime()) return "SCHEDULED";
  if (now.getTime() < exam.endsAt.getTime()) return "OPEN";
  return "CLOSED";
}

export type SettingsLock = "none" | "limited" | "all";

export type ExamPermissions = {
  /** Fixed questions, random rules and their marks. */
  canEditQuestions: boolean;
  settingsLock: SettingsLock;
  canPublish: boolean;
  canUnpublish: boolean;
  canDelete: boolean;
  canArchive: boolean;
  canUnarchive: boolean;
  canAssign: boolean;
};

/**
 * What the owner may still change. Content is frozen at publish (questions are snapshotted);
 * once a student has started, only fields that cannot change anyone's grade stay editable.
 */
export function examPermissions(exam: ExamTimes, attemptCount: number, now: Date): ExamPermissions {
  const phase = examPhase(exam, now);
  const none: ExamPermissions = {
    canEditQuestions: false,
    settingsLock: "all",
    canPublish: false,
    canUnpublish: false,
    canDelete: false,
    canArchive: false,
    canUnarchive: false,
    canAssign: false,
  };
  switch (phase) {
    case "DRAFT":
      return {
        ...none,
        canEditQuestions: true,
        settingsLock: "none",
        canPublish: true,
        canDelete: true,
        canAssign: true,
      };
    case "SCHEDULED":
    case "OPEN":
      return {
        ...none,
        settingsLock: attemptCount > 0 ? "limited" : "none",
        canUnpublish: attemptCount === 0,
        canAssign: true,
      };
    case "CLOSED":
      return {
        ...none,
        settingsLock: attemptCount > 0 ? "limited" : "none",
        canUnpublish: attemptCount === 0,
        canArchive: true,
      };
    case "ARCHIVED":
      return { ...none, canUnarchive: true };
  }
}

/** Fields that stay editable after students have started (none can change a grade). */
export const LIMITED_EDITABLE_FIELDS = [
  "title",
  "instructions",
  "endsAt",
  "maxAttempts",
  "resultsVisibility",
  "reviewMode",
] as const satisfies readonly (keyof ExamSettings)[];

export const SETTING_LABEL: Record<keyof ExamSettings, string> = {
  title: "Title",
  instructions: "Instructions",
  durationMinutes: "Duration",
  startsAt: "Start time",
  endsAt: "End time",
  passMarks: "Pass mark",
  negativeMarkPercent: "Negative marking",
  shuffleQuestions: "Shuffle questions",
  shuffleOptions: "Shuffle options",
  requireFullscreen: "Require fullscreen",
  maxAttempts: "Attempts allowed",
  resultsVisibility: "Result visibility",
  reviewMode: "Review mode",
};

function sameValue(key: keyof ExamSettings, a: ExamSettings, b: ExamSettings): boolean {
  const x = a[key];
  const y = b[key];
  if (x instanceof Date && y instanceof Date) return x.getTime() === y.getTime();
  if (key === "passMarks" || key === "negativeMarkPercent")
    return marksToCents(x as number) === marksToCents(y as number);
  return (x ?? null) === (y ?? null);
}

/**
 * Human-readable reasons why `next` is not allowed once attempts exist (empty = allowed).
 * The window may only be extended and attempts only increased, so nobody loses time or tries.
 */
export function limitedLockViolations(current: ExamSettings, next: ExamSettings): string[] {
  const problems: string[] = [];
  for (const key of Object.keys(SETTING_LABEL) as (keyof ExamSettings)[]) {
    if ((LIMITED_EDITABLE_FIELDS as readonly string[]).includes(key)) continue;
    if (!sameValue(key, current, next)) {
      problems.push(`${SETTING_LABEL[key]} cannot change after students have started.`);
    }
  }
  if (next.endsAt.getTime() < current.endsAt.getTime()) {
    problems.push("The end time can only be extended after students have started.");
  }
  if (next.maxAttempts < current.maxAttempts) {
    problems.push("Attempts allowed can only be increased after students have started.");
  }
  return problems;
}
