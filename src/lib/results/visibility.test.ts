import { describe, expect, it } from "vitest";
import {
  automaticReleaseAt,
  canReleaseResults,
  canWithdrawResults,
  isResultReleased,
  reviewAccess,
  type ReleaseSettings,
} from "./visibility";

const endsAt = new Date("2026-12-01T10:00:00Z");
const before = new Date("2026-12-01T09:00:00Z");
const after = new Date("2026-12-01T11:00:00Z");
const released = new Date("2026-11-30T12:00:00Z");

const exam = (
  resultsVisibility: ReleaseSettings["resultsVisibility"],
  resultsPublishedAt: Date | null = null,
): ReleaseSettings => ({ resultsVisibility, endsAt, resultsPublishedAt });

describe("isResultReleased", () => {
  it("IMMEDIATE is always released", () => {
    expect(isResultReleased(exam("IMMEDIATE"), before)).toBe(true);
  });

  it("AFTER_CLOSE releases when the window ends, or earlier by hand", () => {
    expect(isResultReleased(exam("AFTER_CLOSE"), before)).toBe(false);
    expect(isResultReleased(exam("AFTER_CLOSE"), endsAt)).toBe(true);
    expect(isResultReleased(exam("AFTER_CLOSE", released), before)).toBe(true);
  });

  it("MANUAL waits for the teacher, even after the window", () => {
    expect(isResultReleased(exam("MANUAL"), after)).toBe(false);
    expect(isResultReleased(exam("MANUAL", released), before)).toBe(true);
  });
});

describe("release controls", () => {
  it("tells students when an automatic release happens", () => {
    expect(automaticReleaseAt(exam("AFTER_CLOSE"), before)).toEqual(endsAt);
    expect(automaticReleaseAt(exam("MANUAL"), before)).toBeNull();
    expect(automaticReleaseAt(exam("IMMEDIATE"), before)).toBeNull();
  });

  it("offers release only while results are hidden", () => {
    expect(canReleaseResults(exam("IMMEDIATE"), before)).toBe(false);
    expect(canReleaseResults(exam("AFTER_CLOSE"), before)).toBe(true);
    expect(canReleaseResults(exam("AFTER_CLOSE"), after)).toBe(false);
    expect(canReleaseResults(exam("MANUAL"), after)).toBe(true);
    expect(canReleaseResults(exam("MANUAL", released), after)).toBe(false);
  });

  it("offers withdraw only when it would hide results again", () => {
    expect(canWithdrawResults(exam("MANUAL", released), after)).toBe(true);
    expect(canWithdrawResults(exam("AFTER_CLOSE", released), before)).toBe(true);
    expect(canWithdrawResults(exam("AFTER_CLOSE", released), after)).toBe(false);
    expect(canWithdrawResults(exam("MANUAL"), after)).toBe(false);
  });
});

describe("reviewAccess", () => {
  it("shows nothing before release", () => {
    expect(reviewAccess({ released: false, reviewMode: "FULL", windowOver: true })).toEqual({
      score: false,
      responses: false,
      answerKey: false,
    });
  });

  it("NONE shows the score only", () => {
    expect(reviewAccess({ released: true, reviewMode: "NONE", windowOver: true })).toEqual({
      score: true,
      responses: false,
      answerKey: false,
    });
  });

  it("RESPONSES never shows the answer key", () => {
    expect(reviewAccess({ released: true, reviewMode: "RESPONSES", windowOver: true })).toEqual({
      score: true,
      responses: true,
      answerKey: false,
    });
  });

  it("FULL shows the answer key only once the window is over", () => {
    expect(reviewAccess({ released: true, reviewMode: "FULL", windowOver: false }).answerKey).toBe(
      false,
    );
    expect(reviewAccess({ released: true, reviewMode: "FULL", windowOver: true }).answerKey).toBe(
      true,
    );
  });
});
