import { describe, expect, it } from "vitest";
import { isWithinTolerance, parseDecimal, parseNumericAnswer, type ExactDecimal } from "./decimal";

const d = (text: string): ExactDecimal => {
  const value = parseDecimal(text);
  if (!value) throw new Error(`bad test value ${text}`);
  return value;
};

describe("parseDecimal", () => {
  it.each([
    ["20", 20n, 0],
    ["-3.25", -325n, 2],
    ["+0.5", 5n, 1],
    [".5", 5n, 1],
    ["5.", null, null],
    ["1e3", 1000n, 0],
    ["1.5E-2", 15n, 3],
    ["2.50", 250n, 2],
  ])("%s", (text, units, scale) => {
    const parsed = parseDecimal(text);
    if (units === null) expect(parsed).toBeNull();
    else expect(parsed).toEqual({ units, scale });
  });

  it("rejects junk and absurd exponents", () => {
    for (const text of ["", "-", "abc", "1.2.3", "1e", "--1", "1e999", "١٢"]) {
      expect(parseDecimal(text)).toBeNull();
    }
  });
});

describe("parseNumericAnswer (student input)", () => {
  it.each([
    [" 42 ", "42"],
    ["1 000 000", "1000000"],
    ["1,234.5", "1234.5"],
    ["1,500", "1500"],
    ["1,234,567", "1234567"],
    ["3,14", "3.14"],
    ["0,5", "0.5"],
    ["-2,75", "-2.75"],
    ["6.02e23", "6.02e23"],
  ])("%j is read as %s", (raw, canonical) => {
    expect(parseNumericAnswer(raw)).toEqual(parseDecimal(canonical));
  });

  it("returns null for blank or malformed input", () => {
    for (const raw of ["", "   ", ",", "1,2,", "e5", "+-3"]) {
      expect(parseNumericAnswer(raw)).toBeNull();
    }
  });
});

describe("isWithinTolerance", () => {
  it("is exact where floats are not", () => {
    // 0.1 + 0.2 = 0.30000000000000004 in floating point.
    expect(isWithinTolerance(d("0.3"), d("0.30000000000000004"), d("0"))).toBe(false);
    expect(isWithinTolerance(d("0.3"), d("0.3"), d("0"))).toBe(true);
  });

  it("includes the boundary on both sides", () => {
    expect(isWithinTolerance(d("9.5"), d("10"), d("0.5"))).toBe(true);
    expect(isWithinTolerance(d("10.5"), d("10"), d("0.5"))).toBe(true);
    expect(isWithinTolerance(d("10.51"), d("10"), d("0.5"))).toBe(false);
    expect(isWithinTolerance(d("-10"), d("10"), d("0.5"))).toBe(false);
  });

  it("compares numbers written with different scales and exponents", () => {
    expect(isWithinTolerance(d("2.500"), d("2.5"), d("0"))).toBe(true);
    expect(isWithinTolerance(d("1e3"), d("1000"), d("0"))).toBe(true);
    expect(isWithinTolerance(d("3.14159"), d("3.14"), d("0.01"))).toBe(true);
  });
});
