import { describe, expect, it } from "vitest";
import { manualGradeSchema } from "./grading";

describe("manualGradeSchema", () => {
  it.each(["0", "3", "2.5", "10.25", " 4 "])("accepts %j", (marks) => {
    expect(manualGradeSchema.safeParse({ marks, feedback: "" }).success).toBe(true);
  });

  it.each(["", "-1", "2.555", "abc", "1e2", "12345"])("rejects %j", (marks) => {
    expect(manualGradeSchema.safeParse({ marks, feedback: "" }).success).toBe(false);
  });

  it("trims feedback and limits its length", () => {
    expect(manualGradeSchema.parse({ marks: "1", feedback: "  Good  " }).feedback).toBe("Good");
    expect(manualGradeSchema.safeParse({ marks: "1", feedback: "x".repeat(2001) }).success).toBe(
      false,
    );
  });
});
