import { describe, expect, it } from "vitest";
import { normalizeAnswerText, stemKey } from "./text";

describe("normalizeAnswerText", () => {
  it("trims, collapses whitespace and folds case", () => {
    expect(normalizeAnswerText("  Primary \t\n KEY  ")).toBe("primary key");
  });
  it("treats non-breaking spaces as spaces", () => {
    expect(normalizeAnswerText("foreign key")).toBe("foreign key");
  });
  it("applies Unicode NFKC (full-width characters, ligatures)", () => {
    expect(normalizeAnswerText("ＳＱＬ")).toBe("sql");
    expect(normalizeAnswerText("ﬁle")).toBe("file");
  });
  it("keeps case when asked", () => {
    expect(normalizeAnswerText(" NaCl ", true)).toBe("NaCl");
  });
});

describe("stemKey", () => {
  it("ignores punctuation, case and spacing", () => {
    expect(stemKey("What is a  JOIN?")).toBe(stemKey("what is a join"));
  });
  it("keeps letters in any script and digits", () => {
    expect(stemKey("Größe = 2³?")).toBe("größe 23");
  });
});
