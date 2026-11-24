import { describe, expect, it } from "vitest";
import {
  SAVE_GRACE_MS,
  acceptsWrites,
  availableMinutes,
  clockOffsetMs,
  computeDeadline,
  formatCountdown,
  formatDuration,
  isPastGrace,
  remainingMs,
} from "./timing";

const t = (iso: string) => new Date(iso);

describe("computeDeadline", () => {
  const endsAt = t("2026-12-01T11:00:00Z");

  it("is start + duration when the window allows it", () => {
    expect(computeDeadline(t("2026-12-01T09:00:00Z"), 60, endsAt).toISOString()).toBe(
      "2026-12-01T10:00:00.000Z",
    );
  });

  it("is capped at the window's end for late starters", () => {
    expect(computeDeadline(t("2026-12-01T10:30:00Z"), 60, endsAt).toISOString()).toBe(
      "2026-12-01T11:00:00.000Z",
    );
  });

  it("equals the end exactly when both coincide", () => {
    expect(computeDeadline(t("2026-12-01T10:00:00Z"), 60, endsAt).getTime()).toBe(endsAt.getTime());
  });
});

describe("write acceptance and grace", () => {
  const deadline = t("2026-12-01T10:00:00Z");

  it("accepts writes until deadline + grace, inclusive", () => {
    expect(acceptsWrites(deadline, t("2026-12-01T09:59:59Z"))).toBe(true);
    expect(acceptsWrites(deadline, new Date(deadline.getTime() + SAVE_GRACE_MS))).toBe(true);
    expect(acceptsWrites(deadline, new Date(deadline.getTime() + SAVE_GRACE_MS + 1))).toBe(false);
  });

  it("isPastGrace is the complement", () => {
    expect(isPastGrace(deadline, t("2026-12-01T10:00:04Z"))).toBe(false);
    expect(isPastGrace(deadline, t("2026-12-01T10:00:06Z"))).toBe(true);
  });

  it("remainingMs never goes negative", () => {
    expect(remainingMs(deadline, t("2026-12-01T09:59:00Z"))).toBe(60_000);
    expect(remainingMs(deadline, t("2026-12-01T10:05:00Z"))).toBe(0);
  });
});

describe("clockOffsetMs", () => {
  it("assumes the server stamped the midpoint of the round trip", () => {
    // Client sent at 1000, received at 1200 (local clock); server said 5100 → offset 4000.
    expect(clockOffsetMs(1000, 1200, 5100)).toBe(4000);
  });
  it("can be negative when the client clock is ahead", () => {
    expect(clockOffsetMs(10_000, 10_100, 9_050)).toBe(-1000);
  });
});

describe("formatCountdown", () => {
  it.each([
    [0, "00:00"],
    [999, "00:01"],
    [59_000, "00:59"],
    [299_000, "04:59"],
    [3_600_000, "1:00:00"],
    [3_725_000, "1:02:05"],
    [-5, "00:00"],
  ])("%d ms → %s", (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });
});

describe("availableMinutes", () => {
  it("tells late starters how much time they will really have", () => {
    expect(availableMinutes(t("2026-12-01T10:40:00Z"), 60, t("2026-12-01T11:00:00Z"))).toBe(20);
    expect(availableMinutes(t("2026-12-01T09:00:00Z"), 60, t("2026-12-01T11:00:00Z"))).toBe(60);
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0 s"],
    [-5, "0 s"],
    [44_600, "45 s"],
    [185_000, "3 min 05 s"],
    [3_720_000, "1 h 02 min"],
  ])("%i ms → %s", (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});
