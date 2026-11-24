import { describe, expect, it } from "vitest";
import { deriveSeed, mulberry32, sample, shuffled } from "./shuffle";

describe("mulberry32", () => {
  it("is deterministic for a seed and in [0, 1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const xs = Array.from({ length: 1000 }, () => a());
    expect(xs).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it("differs between seeds", () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("is roughly uniform", () => {
    const rng = mulberry32(7);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 100_000; i++) buckets[Math.floor(rng() * 10)]++;
    for (const count of buckets) expect(Math.abs(count - 10_000)).toBeLessThan(500);
  });
});

describe("deriveSeed", () => {
  it("gives independent, stable seeds per label", () => {
    expect(deriveSeed(5, "order")).toBe(deriveSeed(5, "order"));
    expect(deriveSeed(5, "order")).not.toBe(deriveSeed(5, "opts:q1"));
    expect(deriveSeed(5, "order")).not.toBe(deriveSeed(6, "order"));
  });

  it("has no collisions across many consecutive seeds (regression)", () => {
    const seen = new Set(Array.from({ length: 10_000 }, (_, s) => deriveSeed(s, "order")));
    expect(seen.size).toBe(10_000);
  });
});

describe("shuffled / sample", () => {
  const items = Array.from({ length: 20 }, (_, i) => i);

  it("returns a permutation and never mutates the input", () => {
    const copy = [...items];
    const out = shuffled(items, mulberry32(1));
    expect(items).toEqual(copy);
    expect([...out].sort((a, b) => a - b)).toEqual(items);
    expect(out).not.toEqual(items);
  });

  it("is deterministic for the same seed", () => {
    expect(shuffled(items, mulberry32(9))).toEqual(shuffled(items, mulberry32(9)));
  });

  it("places every item in every position about equally often (unbiased)", () => {
    const counts = Array.from({ length: 4 }, () => new Array(4).fill(0));
    const rng = mulberry32(123);
    for (let i = 0; i < 40_000; i++)
      shuffled([0, 1, 2, 3], rng).forEach((v, pos) => counts[v]![pos]++);
    for (const row of counts) for (const c of row) expect(Math.abs(c - 10_000)).toBeLessThan(400);
  });

  it("samples k distinct items", () => {
    const picked = sample(items, 5, mulberry32(3));
    expect(new Set(picked).size).toBe(5);
    expect(picked.every((x) => items.includes(x))).toBe(true);
  });

  it("refuses to sample more than available", () => {
    expect(() => sample([1, 2], 3, mulberry32(1))).toThrow();
  });
});
