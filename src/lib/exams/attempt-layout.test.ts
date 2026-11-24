import { describe, expect, it } from "vitest";
import { buildAttemptLayout, type LayoutInput } from "./attempt-layout";

const choice = (id: string) => ({
  examQuestionId: id,
  type: "SINGLE_CHOICE" as const,
  optionIds: [`${id}a`, `${id}b`, `${id}c`, `${id}d`],
});

const input = (over: Partial<LayoutInput> = {}): LayoutInput => ({
  fixed: [
    { ...choice("f2"), position: 1 },
    { ...choice("f1"), position: 0 },
  ],
  rules: [
    { id: "r1", position: 0, count: 2, pool: ["p1", "p2", "p3", "p4", "p5"].map(choice) },
    {
      id: "r2",
      position: 1,
      count: 1,
      pool: [
        { examQuestionId: "t1", type: "TRUE_FALSE", optionIds: ["T", "F"] },
        { examQuestionId: "t2", type: "TRUE_FALSE", optionIds: ["T2", "F2"] },
      ],
    },
  ],
  shuffleQuestions: false,
  shuffleOptions: false,
  seed: 1234,
  ...over,
});

const ids = (layout: ReturnType<typeof buildAttemptLayout>) => layout.map((l) => l.examQuestionId);

describe("buildAttemptLayout", () => {
  it("draws the right number from each rule, with no duplicates", () => {
    const layout = buildAttemptLayout(input());
    expect(layout).toHaveLength(5);
    expect(new Set(ids(layout)).size).toBe(5);
    expect(ids(layout).filter((id) => id.startsWith("p"))).toHaveLength(2);
    expect(ids(layout).filter((id) => id.startsWith("t"))).toHaveLength(1);
  });

  it("without shuffling: fixed questions first (by position), then rules in order", () => {
    const layout = buildAttemptLayout(input());
    expect(ids(layout).slice(0, 2)).toEqual(["f1", "f2"]);
    expect(layout.map((l) => l.position)).toEqual([0, 1, 2, 3, 4]);
    expect(layout[0]!.optionOrder).toEqual(["f1a", "f1b", "f1c", "f1d"]);
  });

  it("is identical for the same seed (resume after refresh)", () => {
    const opts = { shuffleQuestions: true, shuffleOptions: true };
    expect(buildAttemptLayout(input(opts))).toEqual(buildAttemptLayout(input(opts)));
  });

  it("differs between students (different seeds)", () => {
    const orders = new Set(
      Array.from({ length: 20 }, (_, seed) =>
        ids(buildAttemptLayout(input({ seed, shuffleQuestions: true }))).join(","),
      ),
    );
    expect(orders.size).toBeGreaterThan(10);
  });

  it("shuffles choice options but never true/false", () => {
    const layouts = Array.from({ length: 20 }, (_, seed) =>
      buildAttemptLayout(input({ seed, shuffleOptions: true })),
    );
    const firstOrders = new Set(
      layouts.map((l) => l.find((x) => x.examQuestionId === "f1")!.optionOrder.join("")),
    );
    expect(firstOrders.size).toBeGreaterThan(1);
    for (const l of layouts) {
      const tf = l.find((x) => x.examQuestionId.startsWith("t"))!;
      expect(tf.optionOrder[1]).toMatch(/^F/);
    }
  });

  it("keeps each question's option shuffle independent of the question order", () => {
    const a = buildAttemptLayout(input({ shuffleOptions: true, shuffleQuestions: false }));
    const b = buildAttemptLayout(input({ shuffleOptions: true, shuffleQuestions: true }));
    const order = (l: typeof a) => l.find((x) => x.examQuestionId === "f1")!.optionOrder;
    expect(order(a)).toEqual(order(b));
  });

  it("covers every pool question across many seeds (sampling is not stuck)", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 50; seed++)
      ids(buildAttemptLayout(input({ seed }))).forEach((id) => seen.add(id));
    expect([...seen].filter((id) => id.startsWith("p")).sort()).toEqual([
      "p1",
      "p2",
      "p3",
      "p4",
      "p5",
    ]);
  });
});
