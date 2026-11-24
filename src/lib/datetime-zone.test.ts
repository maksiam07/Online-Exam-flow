import { describe, expect, it } from "vitest";
import { formatReadable, formatSortable, isValidTimeZone } from "./datetime-zone";

const date = new Date("2026-11-24T23:30:00Z");

describe("datetime-zone", () => {
  it("validates IANA time zones", () => {
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Asia/Dhaka")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
  });

  it("formats in the given zone, crossing midnight", () => {
    expect(formatSortable(date, "UTC")).toBe("2026-11-24 23:30");
    expect(formatSortable(date, "Asia/Dhaka")).toBe("2026-11-25 05:30");
  });

  it("falls back to UTC for an invalid zone", () => {
    expect(formatSortable(date, "Nope/Nope")).toBe("2026-11-24 23:30");
    expect(formatReadable(date, "Nope/Nope")).toMatch(/\(UTC\)$/);
  });

  it("produces a readable form with the zone name", () => {
    const text = formatReadable(date, "Asia/Dhaka");
    expect(text).toContain("25 Nov 2026");
    expect(text).toContain("05:30");
    expect(text.endsWith("(Asia/Dhaka)")).toBe(true);
  });
});
