import { describe, expect, it } from "vitest";
import { bankInputSchema, marksSchema, questionInputSchema, topicNameSchema } from "./question";

const base = {
  bankId: "bank1",
  stem: "What is 2 + 2?",
  difficulty: "EASY",
  marks: 2,
  topicIds: [],
};
const opt = (text: string, isCorrect = false) => ({ text, isCorrect });

function issues(input: unknown) {
  const result = questionInputSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

describe("marksSchema", () => {
  it.each([
    [1, true],
    ["2.5", true],
    [0.25, true],
    [1000, true],
    [0, false],
    [-1, false],
    [1000.01, false],
    [1.234, false],
    ["abc", false],
  ])("%j → %s", (value, ok) => {
    expect(marksSchema.safeParse(value).success).toBe(ok);
  });
});

describe("single choice", () => {
  const valid = { ...base, type: "SINGLE_CHOICE", options: [opt("3"), opt("4", true), opt("5")] };

  it("accepts exactly one correct option", () => {
    expect(issues(valid)).toEqual([]);
  });

  it("rejects zero or two correct options", () => {
    expect(issues({ ...valid, options: [opt("3"), opt("4")] })[0]?.message).toMatch(/exactly one/);
    expect(issues({ ...valid, options: [opt("3", true), opt("4", true)] })[0]?.message).toMatch(
      /exactly one/,
    );
  });

  it("needs 2–8 options", () => {
    expect(issues({ ...valid, options: [opt("4", true)] })[0]?.message).toMatch(/at least 2/);
    const nine = Array.from({ length: 9 }, (_, i) => opt(`o${i}`, i === 0));
    expect(issues({ ...valid, options: nine })[0]?.message).toMatch(/at most 8/);
  });

  it("flags duplicate option texts (ignoring case and spacing)", () => {
    const result = issues({ ...valid, options: [opt("Four", true), opt("  four ")] });
    expect(result).toEqual([{ path: "options.1.text", message: "Same text as option 1" }]);
  });

  it("rejects empty option text", () => {
    expect(issues({ ...valid, options: [opt("", true), opt("x")] })[0]?.path).toBe(
      "options.0.text",
    );
  });

  it("trims the stem and rejects one that is too short", () => {
    expect(issues({ ...valid, stem: "  ?  " })[0]?.path).toBe("stem");
  });
});

describe("multiple choice", () => {
  const valid = {
    ...base,
    type: "MULTIPLE_CHOICE",
    options: [opt("2", true), opt("3", true), opt("4")],
  };

  it("accepts several correct options and defaults to partial credit", () => {
    const parsed = questionInputSchema.parse(valid);
    expect(parsed.type === "MULTIPLE_CHOICE" && parsed.scoringMode).toBe("PARTIAL");
  });

  it("requires at least one correct option", () => {
    expect(issues({ ...valid, options: [opt("a"), opt("b")] })[0]?.message).toMatch(/at least one/);
  });

  it("accepts all-or-nothing scoring", () => {
    expect(issues({ ...valid, scoringMode: "ALL_OR_NOTHING" })).toEqual([]);
  });
});

describe("true / false", () => {
  it("requires a boolean answer", () => {
    expect(issues({ ...base, type: "TRUE_FALSE", correctAnswer: true })).toEqual([]);
    expect(issues({ ...base, type: "TRUE_FALSE" })[0]?.path).toBe("correctAnswer");
  });
});

describe("short answer", () => {
  const valid = { ...base, type: "SHORT_ANSWER", acceptedAnswers: ["SELECT", "select statement"] };

  it("accepts a list of answers", () => {
    expect(issues(valid)).toEqual([]);
  });

  it("requires at least one answer", () => {
    expect(issues({ ...valid, acceptedAnswers: [] })[0]?.path).toBe("acceptedAnswers");
  });

  it("flags duplicates case-insensitively unless the question is case-sensitive", () => {
    expect(issues({ ...valid, acceptedAnswers: ["Paris", "paris "] })[0]?.path).toBe(
      "acceptedAnswers.1",
    );
    expect(issues({ ...valid, acceptedAnswers: ["Paris", "paris"], caseSensitive: true })).toEqual(
      [],
    );
  });
});

describe("numeric", () => {
  const valid = { ...base, type: "NUMERIC", numericAnswer: "3.14159", tolerance: "0.01" };

  it("coerces numeric strings", () => {
    const parsed = questionInputSchema.parse(valid);
    expect(parsed.type === "NUMERIC" && [parsed.numericAnswer, parsed.tolerance]).toEqual([
      3.14159, 0.01,
    ]);
  });

  it("allows negative answers and zero tolerance", () => {
    expect(issues({ ...valid, numericAnswer: -40, tolerance: 0 })).toEqual([]);
  });

  it("rejects negative tolerance, non-numbers and excess precision", () => {
    expect(issues({ ...valid, tolerance: -1 })[0]?.path).toBe("tolerance");
    expect(issues({ ...valid, numericAnswer: "abc" })[0]?.path).toBe("numericAnswer");
    expect(issues({ ...valid, numericAnswer: "1.1234567" })[0]?.path).toBe("numericAnswer");
  });
});

describe("essay", () => {
  it("needs only the common fields", () => {
    expect(issues({ ...base, type: "ESSAY", explanation: "Model answer…" })).toEqual([]);
  });
  it("turns an empty explanation into undefined", () => {
    const parsed = questionInputSchema.parse({ ...base, type: "ESSAY", explanation: "   " });
    expect(parsed.explanation).toBeUndefined();
  });
});

it("rejects an unknown question type", () => {
  expect(questionInputSchema.safeParse({ ...base, type: "MATCHING" }).success).toBe(false);
});

describe("banks and topics", () => {
  it("validates bank input", () => {
    expect(
      bankInputSchema.safeParse({ name: "SQL basics", subjectId: "s1", visibility: "SHARED" })
        .success,
    ).toBe(true);
    expect(
      bankInputSchema.safeParse({ name: "x", subjectId: "s1", visibility: "PUBLIC" }).success,
    ).toBe(false);
  });

  it("collapses whitespace in topic names", () => {
    expect(topicNameSchema.parse("  Query   optimisation ")).toBe("Query optimisation");
  });
});

describe("question picture", () => {
  const essay = { ...base, type: "ESSAY" };

  it("is optional", () => {
    expect(issues(essay)).toEqual([]);
    expect(issues({ ...essay, imageId: "", imageAlt: "" })).toEqual([]);
  });

  it("needs a description of at least 3 characters when a picture is attached", () => {
    expect(issues({ ...essay, imageId: "img1" })).toEqual([
      {
        path: "imageAlt",
        message: "Describe the picture (at least 3 characters) for students who cannot see it",
      },
    ]);
    expect(issues({ ...essay, imageId: "img1", imageAlt: " ab " })).toHaveLength(1);
    expect(issues({ ...essay, imageId: "img1", imageAlt: "A right-angled triangle" })).toEqual([]);
  });

  it("limits the description length", () => {
    expect(issues({ ...essay, imageId: "img1", imageAlt: "x".repeat(301) })).toHaveLength(1);
  });
});
