import { describe, expect, it } from "vitest";
import { createExamSchema, examRuleSchema, examSettingsSchema } from "./exam";

const valid = {
  title: "Quiz 1",
  instructions: "",
  durationMinutes: "30",
  startsAt: "2026-12-01T09:00:00.000Z",
  endsAt: "2026-12-01T10:00:00.000Z",
  passMarks: "10",
  negativeMarkPercent: "25",
  shuffleQuestions: true,
  shuffleOptions: false,
  requireFullscreen: false,
  maxAttempts: "1",
  resultsVisibility: "AFTER_CLOSE",
  reviewMode: "RESPONSES",
};

const pathsOf = (input: unknown) => {
  const r = examSettingsSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("examSettingsSchema", () => {
  it("coerces numbers, parses ISO dates and drops empty instructions", () => {
    const s = examSettingsSchema.parse(valid);
    expect(s).toMatchObject({
      durationMinutes: 30,
      passMarks: 10,
      negativeMarkPercent: 25,
      maxAttempts: 1,
    });
    expect(s.startsAt).toBeInstanceOf(Date);
    expect(s.instructions).toBeUndefined();
  });

  it("accepts timestamps with a zone offset", () => {
    expect(
      pathsOf({
        ...valid,
        startsAt: "2026-12-01T15:00:00+06:00",
        endsAt: "2026-12-01T16:00:00+06:00",
      }),
    ).toEqual([]);
  });

  it("rejects timestamps without a zone (ambiguous)", () => {
    expect(pathsOf({ ...valid, startsAt: "2026-12-01T09:00" })).toContain("startsAt");
  });

  it("requires the window to end after it starts", () => {
    expect(pathsOf({ ...valid, endsAt: valid.startsAt })).toEqual(["endsAt"]);
  });

  it("requires the window to fit the duration", () => {
    const r = examSettingsSchema.safeParse({ ...valid, durationMinutes: "90" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(
      /window \(60 min\) is shorter than the exam duration \(90 min\)/,
    );
  });

  it.each([
    ["durationMinutes", "0"],
    ["durationMinutes", "1.5"],
    ["durationMinutes", "601"],
    ["passMarks", "-1"],
    ["passMarks", "1.234"],
    ["negativeMarkPercent", "101"],
    ["maxAttempts", "0"],
    ["maxAttempts", "11"],
    ["resultsVisibility", "SOMETIMES"],
    ["title", "ab"],
  ])("rejects %s = %j", (field, value) => {
    expect(pathsOf({ ...valid, [field]: value })).toContain(field);
  });

  it("createExamSchema also requires a subject", () => {
    expect(createExamSchema.safeParse(valid).success).toBe(false);
    expect(createExamSchema.safeParse({ ...valid, subjectId: "s1" }).success).toBe(true);
  });
});

describe("examRuleSchema", () => {
  it("treats empty filters as 'any'", () => {
    expect(
      examRuleSchema.parse({
        count: "5",
        marksEach: "2",
        bankId: "",
        topicId: "",
        difficulty: "",
        type: "",
      }),
    ).toEqual({
      count: 5,
      marksEach: 2,
      bankId: undefined,
      topicId: undefined,
      difficulty: undefined,
      type: undefined,
    });
  });

  it("validates count and marks", () => {
    expect(examRuleSchema.safeParse({ count: "0", marksEach: "1" }).success).toBe(false);
    expect(examRuleSchema.safeParse({ count: "2", marksEach: "0" }).success).toBe(false);
    expect(
      examRuleSchema.safeParse({ count: "2", marksEach: "1", difficulty: "BRUTAL" }).success,
    ).toBe(false);
  });
});
