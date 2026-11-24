import { describe, expect, it } from "vitest";
import {
  fromDateTimeLocalValue,
  localValueToIso,
  nextFullHour,
  toDateTimeLocalValue,
} from "./datetime-local";

describe("datetime-local helpers (run in the machine's own timezone)", () => {
  it("round-trips through the input format", () => {
    const value = "2026-12-01T09:30";
    const date = fromDateTimeLocalValue(value);
    expect(date).not.toBeNull();
    expect(toDateTimeLocalValue(date!)).toBe(value);
  });

  it("interprets the value as local time", () => {
    const date = fromDateTimeLocalValue("2026-12-01T09:30")!;
    expect([date.getHours(), date.getMinutes(), date.getDate()]).toEqual([9, 30, 1]);
  });

  it("rejects malformed values", () => {
    expect(fromDateTimeLocalValue("")).toBeNull();
    expect(fromDateTimeLocalValue("01/12/2026 09:30")).toBeNull();
    expect(fromDateTimeLocalValue("2026-13-45T99:99")).toBeNull();
    expect(localValueToIso("nonsense")).toBe("");
  });

  it("produces an ISO instant for the server", () => {
    const iso = localValueToIso("2026-12-01T09:30");
    expect(new Date(iso).getTime()).toBe(fromDateTimeLocalValue("2026-12-01T09:30")!.getTime());
    expect(iso).toMatch(/Z$/);
  });

  it("nextFullHour rounds up to the next hour", () => {
    const d = nextFullHour(new Date(2026, 11, 1, 9, 17), 0);
    expect([d.getHours(), d.getMinutes()]).toEqual([10, 0]);
    expect(nextFullHour(new Date(2026, 11, 1, 23, 5), 1).getDate()).toBe(2);
  });
});
