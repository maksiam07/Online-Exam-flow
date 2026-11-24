import { describe, expect, it } from "vitest";
import { isAnswered, parseStoredResponse, validateResponse } from "./responses";

const single = { type: "SINGLE_CHOICE" as const, optionIds: ["a", "b", "c"] };
const multi = { type: "MULTIPLE_CHOICE" as const, optionIds: ["a", "b", "c"] };
const short = { type: "SHORT_ANSWER" as const, optionIds: [] };
const essay = { type: "ESSAY" as const, optionIds: [] };
const numeric = { type: "NUMERIC" as const, optionIds: [] };

describe("validateResponse", () => {
  it("treats null as 'cleared'", () => {
    expect(validateResponse(single, null)).toEqual({ ok: true, value: null });
  });

  it("accepts one option for single choice and normalises an empty choice to null", () => {
    expect(validateResponse(single, { kind: "choice", optionIds: ["b"] })).toEqual({
      ok: true,
      value: { kind: "choice", optionIds: ["b"] },
    });
    expect(validateResponse(single, { kind: "choice", optionIds: [] })).toEqual({
      ok: true,
      value: null,
    });
  });

  it("rejects two options for single choice and true/false", () => {
    expect(validateResponse(single, { kind: "choice", optionIds: ["a", "b"] }).ok).toBe(false);
    expect(
      validateResponse(
        { type: "TRUE_FALSE", optionIds: ["t", "f"] },
        { kind: "choice", optionIds: ["t", "f"] },
      ).ok,
    ).toBe(false);
  });

  it("accepts several options for multiple choice", () => {
    expect(validateResponse(multi, { kind: "choice", optionIds: ["a", "c"] }).ok).toBe(true);
  });

  it("rejects options from another question (tampering) and duplicates", () => {
    expect(validateResponse(multi, { kind: "choice", optionIds: ["a", "zzz"] })).toEqual({
      ok: false,
      error: "Unknown option.",
    });
    expect(validateResponse(multi, { kind: "choice", optionIds: ["a", "a"] }).ok).toBe(false);
  });

  it("rejects the wrong kind for a question type", () => {
    expect(validateResponse(single, { kind: "text", text: "a" }).ok).toBe(false);
    expect(validateResponse(short, { kind: "choice", optionIds: [] }).ok).toBe(false);
    expect(validateResponse(numeric, { kind: "text", text: "3" }).ok).toBe(false);
  });

  it("limits short answers to 200 characters but allows long essays", () => {
    expect(validateResponse(short, { kind: "text", text: "x".repeat(201) }).ok).toBe(false);
    expect(validateResponse(essay, { kind: "text", text: "x".repeat(5000) }).ok).toBe(true);
    expect(validateResponse(essay, { kind: "text", text: "x".repeat(20_001) }).ok).toBe(false);
  });

  it("turns blank text into null", () => {
    expect(validateResponse(short, { kind: "text", text: "   " })).toEqual({
      ok: true,
      value: null,
    });
  });

  it("keeps numeric input as trimmed text and rejects letters", () => {
    expect(validateResponse(numeric, { kind: "number", value: " -3.14 " })).toEqual({
      ok: true,
      value: { kind: "number", value: "-3.14" },
    });
    expect(validateResponse(numeric, { kind: "number", value: "1e3" }).ok).toBe(true);
    expect(validateResponse(numeric, { kind: "number", value: "ten" }).ok).toBe(false);
  });

  it("rejects garbage", () => {
    expect(validateResponse(single, { kind: "hack" }).ok).toBe(false);
    expect(validateResponse(single, "B").ok).toBe(false);
  });
});

describe("isAnswered / parseStoredResponse", () => {
  it("knows when a response counts as answered", () => {
    expect(isAnswered(null)).toBe(false);
    expect(isAnswered({ kind: "choice", optionIds: [] })).toBe(false);
    expect(isAnswered({ kind: "text", text: " " })).toBe(false);
    expect(isAnswered({ kind: "number", value: "0" })).toBe(true);
  });

  it("returns null for anything malformed in the database", () => {
    expect(parseStoredResponse({ kind: "choice", optionIds: ["a"] })).toEqual({
      kind: "choice",
      optionIds: ["a"],
    });
    expect(parseStoredResponse({ weird: true })).toBeNull();
    expect(parseStoredResponse(undefined)).toBeNull();
  });
});
