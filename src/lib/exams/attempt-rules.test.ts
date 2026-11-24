import { describe, expect, it } from "vitest";
import { canStartAttempt, proctorBatchSchema, saveBatchSchema } from "./attempt-rules";

describe("canStartAttempt", () => {
  const base = { phase: "OPEN" as const, attemptsUsed: 0, maxAttempts: 1, hasActiveAttempt: false };

  it("allows a first attempt while the exam is open", () => {
    expect(canStartAttempt(base)).toEqual({ ok: true });
  });

  it.each([
    [{ hasActiveAttempt: true }, "IN_PROGRESS"],
    [{ phase: "SCHEDULED" as const }, "NOT_OPEN_YET"],
    [{ phase: "CLOSED" as const }, "CLOSED"],
    [{ phase: "ARCHIVED" as const }, "CLOSED"],
    [{ attemptsUsed: 1 }, "NO_ATTEMPTS_LEFT"],
  ])("%j → %s", (over, reason) => {
    expect(canStartAttempt({ ...base, ...over })).toMatchObject({ ok: false, reason });
  });

  it("allows a second attempt when two are permitted", () => {
    expect(canStartAttempt({ ...base, attemptsUsed: 1, maxAttempts: 2 })).toEqual({ ok: true });
  });
});

describe("request schemas", () => {
  it("validates autosave batches", () => {
    expect(
      saveBatchSchema.safeParse({
        answers: [
          { answerId: "a1", revision: 3, response: null, flagged: false, timeSpentMs: 1000 },
        ],
      }).success,
    ).toBe(true);
    expect(
      saveBatchSchema.safeParse({
        answers: [{ answerId: "a1", revision: -1, response: null, flagged: false, timeSpentMs: 0 }],
      }).success,
    ).toBe(false);
  });

  it("validates proctor event batches", () => {
    expect(
      proctorBatchSchema.safeParse({
        events: [{ type: "TAB_HIDDEN", occurredAt: new Date().toISOString(), awayMs: 1200 }],
      }).success,
    ).toBe(true);
    expect(
      proctorBatchSchema.safeParse({
        events: [{ type: "SCREENSHOT", occurredAt: new Date().toISOString() }],
      }).success,
    ).toBe(false);
    expect(proctorBatchSchema.safeParse({ events: [] }).success).toBe(false);
  });
});
