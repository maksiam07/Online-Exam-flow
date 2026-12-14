import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderResultPdf, type ResultSlip } from "./result-document";

const slip: ResultSlip = {
  examTitle: "Diagnostic test — Week 1",
  subject: "CSE201 — Database Systems",
  studentName: "Zoë O’Brien 李",
  studentEmail: "zoe@example.test",
  attemptNo: 2,
  startedAt: "Tue, 24 Nov 2026, 09:00 (UTC)",
  submittedAt: "Tue, 24 Nov 2026, 09:40 (UTC)",
  timedOut: true,
  score: "11.33",
  maxScore: "18",
  percentage: "62.94",
  passMarks: "9",
  passed: true,
  provisional: false,
  counts: { CORRECT: 4, PARTIAL: 1, INCORRECT: 2, UNANSWERED: 1, PENDING: 1 },
  items: Array.from({ length: 30 }, (_, i) => ({
    number: i + 1,
    stem: `Question ${i + 1}: which statement about x ≤ 5 is true? ${"Long text ".repeat(i % 4 === 0 ? 40 : 2)}`,
    response: i % 5 === 0 ? "" : "Option B; Option C",
    awarded: i % 3 === 0 ? "-0.5" : i % 7 === 0 ? null : "1",
    marks: "1",
    outcome: i % 7 === 0 ? "PENDING" : i % 3 === 0 ? "INCORRECT" : "CORRECT",
    feedback: i === 1 ? "Good — but explain why." : null,
  })),
  generatedAt: "Wed, 25 Nov 2026, 10:00 (UTC)",
};

describe("renderResultPdf", () => {
  it("renders a multi-page PDF, even with characters the font cannot draw", async () => {
    const bytes = await renderResultPdf(slip);
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(Number(/\/Count (\d+)/.exec(text)?.[1])).toBeGreaterThan(1);
    if (process.env.PDF_PREVIEW) writeFileSync(process.env.PDF_PREVIEW, bytes);
  });

  it("renders a slip without the question list", async () => {
    const bytes = await renderResultPdf({ ...slip, items: null, provisional: true });
    expect(new TextDecoder("latin1").decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
