import { describe, expect, it } from "vitest";
import { SEED_BANKS } from "../../../../prisma/seed-data/questions";
import { parseSheetRow } from "./rows";

describe("seed question banks", () => {
  for (const bank of SEED_BANKS) {
    it(`${bank.name}: every question is valid`, () => {
      const invalid = bank.questions
        .map((row, i) => ({ i: i + 1, result: parseSheetRow(row) }))
        .filter(({ result }) => !result.ok);
      expect(invalid).toEqual([]);
    });
  }

  it("covers every question type and difficulty (needed for random exam rules)", () => {
    const parsed = SEED_BANKS.flatMap((b) => b.questions.map(parseSheetRow)).flatMap((r) =>
      r.ok ? [r.question] : [],
    );
    expect(new Set(parsed.map((q) => q.type)).size).toBe(6);
    expect(new Set(parsed.map((q) => q.difficulty))).toEqual(new Set(["EASY", "MEDIUM", "HARD"]));
  });
});
