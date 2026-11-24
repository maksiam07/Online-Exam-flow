import { describe, expect, it } from "vitest";
import { centsToMarks, marksToCents, percentOf, sumCents } from "./marks";

describe("marksToCents", () => {
  it.each([
    [1, 100],
    ["2.5", 250],
    ["0.05", 5],
    ["10.00", 1000],
    [1.15, 115],
    ["0.125", 13],
    ["-0.5", -50],
    [{ toString: () => "3.75" }, 375],
  ])("%j → %d", (input, cents) => {
    expect(marksToCents(input as never)).toBe(cents);
  });

  it("avoids floating-point drift (0.1 + 0.2)", () => {
    expect(sumCents([marksToCents(0.1), marksToCents(0.2)])).toBe(30);
  });

  it("rejects garbage", () => {
    expect(() => marksToCents("abc")).toThrow();
    expect(() => marksToCents("1e3")).toThrow();
  });
});

describe("centsToMarks", () => {
  it.each([
    [1250, "12.5"],
    [1200, "12"],
    [5, "0.05"],
    [-75, "-0.75"],
    [0, "0"],
  ])("%d → %s", (cents, text) => {
    expect(centsToMarks(cents)).toBe(text);
  });

  it("round-trips", () => {
    for (const v of ["0.01", "3.3", "999.99", "42"]) expect(centsToMarks(marksToCents(v))).toBe(v);
  });
});

describe("percentOf", () => {
  it("rounds to two decimals and handles a zero maximum", () => {
    expect(percentOf(200, 300)).toBe(66.67);
    expect(percentOf(5, 0)).toBe(0);
  });
});
