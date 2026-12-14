import { describe, expect, it } from "vitest";
import {
  breakdownText,
  countOutcomes,
  OUTCOME_LABEL,
  provisionalScoreText,
  resultOutcome,
} from "./outcome";

describe("resultOutcome", () => {
  it("is pass or fail once every answer is marked", () => {
    expect(resultOutcome({ passed: true, status: "FINAL" })).toBe("PASSED");
    expect(resultOutcome({ passed: false, status: "FINAL" })).toBe("NOT_PASSED");
  });

  it("never says not passed while answers wait for the teacher", () => {
    expect(resultOutcome({ passed: false, status: "PROVISIONAL" })).toBe("WAITING");
    expect(OUTCOME_LABEL.WAITING).toBe("Waiting for marking");
  });

  it("keeps a provisional pass, because marking only adds marks", () => {
    expect(resultOutcome({ passed: true, status: "PROVISIONAL" })).toBe("PASSED");
  });
});

describe("countOutcomes and breakdownText", () => {
  it("counts every question once, including partly correct and waiting ones", () => {
    const counts = countOutcomes([
      "CORRECT",
      "CORRECT",
      "CORRECT",
      "CORRECT",
      "PARTIAL",
      "PENDING",
    ]);
    expect(breakdownText(counts)).toBe(
      "4 correct · 1 partly correct · 0 incorrect · 0 not answered · 1 waiting for marking",
    );
  });

  it("leaves out the optional parts when there are none", () => {
    expect(breakdownText(countOutcomes(["CORRECT", "INCORRECT", "UNANSWERED"]))).toBe(
      "1 correct · 1 incorrect · 1 not answered",
    );
  });
});

describe("provisionalScoreText", () => {
  it("hides a zero that only means nothing is marked yet", () => {
    expect(provisionalScoreText("0", "10")).toBe("Not marked yet");
  });

  it("shows the marks given so far", () => {
    expect(provisionalScoreText("6", "10")).toBe("6 / 10 so far");
    expect(provisionalScoreText("0.5", "10")).toBe("0.5 / 10 so far");
  });
});
