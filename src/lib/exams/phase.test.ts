import { describe, expect, it } from "vitest";
import type { ExamSettings } from "@/lib/validation/exam";
import { examPermissions, examPhase, limitedLockViolations } from "./phase";

const t = (iso: string) => new Date(iso);
const window = { startsAt: t("2026-12-01T09:00:00Z"), endsAt: t("2026-12-01T11:00:00Z") };

describe("examPhase", () => {
  it.each([
    ["DRAFT", "2026-12-01T10:00:00Z", "DRAFT"],
    ["ARCHIVED", "2026-12-01T10:00:00Z", "ARCHIVED"],
    ["PUBLISHED", "2026-12-01T08:59:59Z", "SCHEDULED"],
    ["PUBLISHED", "2026-12-01T09:00:00Z", "OPEN"],
    ["PUBLISHED", "2026-12-01T10:59:59Z", "OPEN"],
    ["PUBLISHED", "2026-12-01T11:00:00Z", "CLOSED"],
  ] as const)("%s at %s → %s", (status, now, phase) => {
    expect(examPhase({ status, ...window }, t(now))).toBe(phase);
  });
});

describe("examPermissions", () => {
  const at = (status: "DRAFT" | "PUBLISHED" | "ARCHIVED", now: string, attempts = 0) =>
    examPermissions({ status, ...window }, attempts, t(now));

  it("drafts are fully editable and deletable", () => {
    expect(at("DRAFT", "2026-12-01T10:00:00Z")).toMatchObject({
      canEditQuestions: true,
      settingsLock: "none",
      canPublish: true,
      canDelete: true,
      canAssign: true,
    });
  });

  it("published exams freeze their questions", () => {
    const p = at("PUBLISHED", "2026-11-30T10:00:00Z");
    expect(p).toMatchObject({
      canEditQuestions: false,
      canDelete: false,
      canUnpublish: true,
      settingsLock: "none",
    });
  });

  it("once anyone has started, settings are limited and unpublishing is impossible", () => {
    expect(at("PUBLISHED", "2026-12-01T10:00:00Z", 3)).toMatchObject({
      settingsLock: "limited",
      canUnpublish: false,
    });
  });

  it("only closed exams can be archived; archived exams are read-only", () => {
    expect(at("PUBLISHED", "2026-12-01T10:00:00Z").canArchive).toBe(false);
    expect(at("PUBLISHED", "2026-12-02T00:00:00Z").canArchive).toBe(true);
    expect(at("ARCHIVED", "2026-12-02T00:00:00Z")).toMatchObject({
      settingsLock: "all",
      canUnarchive: true,
      canAssign: false,
    });
  });
});

describe("limitedLockViolations", () => {
  const current: ExamSettings = {
    title: "Quiz",
    instructions: undefined,
    durationMinutes: 30,
    ...window,
    passMarks: 5,
    negativeMarkPercent: 0,
    shuffleQuestions: true,
    shuffleOptions: true,
    requireFullscreen: false,
    maxAttempts: 1,
    resultsVisibility: "AFTER_CLOSE",
    reviewMode: "RESPONSES",
  };

  it("allows the harmless fields", () => {
    expect(
      limitedLockViolations(current, {
        ...current,
        title: "Quiz (updated)",
        instructions: "Bring a calculator",
        endsAt: t("2026-12-01T12:00:00Z"),
        maxAttempts: 2,
        resultsVisibility: "MANUAL",
        reviewMode: "FULL",
      }),
    ).toEqual([]);
  });

  it("blocks anything that could change a grade or someone's time", () => {
    expect(
      limitedLockViolations(current, {
        ...current,
        durationMinutes: 20,
        passMarks: 6,
        negativeMarkPercent: 25,
      }),
    ).toEqual([
      "Duration cannot change after students have started.",
      "Pass mark cannot change after students have started.",
      "Negative marking cannot change after students have started.",
    ]);
  });

  it("only lets the window be extended and attempts increased", () => {
    expect(
      limitedLockViolations(current, { ...current, endsAt: t("2026-12-01T10:30:00Z") }),
    ).toEqual(["The end time can only be extended after students have started."]);
    expect(
      limitedLockViolations({ ...current, maxAttempts: 3 }, { ...current, maxAttempts: 2 }),
    ).toEqual(["Attempts allowed can only be increased after students have started."]);
  });

  it("treats equal decimals as unchanged", () => {
    expect(limitedLockViolations(current, { ...current, passMarks: 5.0 })).toEqual([]);
  });
});
