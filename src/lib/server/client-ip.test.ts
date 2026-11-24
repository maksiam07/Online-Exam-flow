import { describe, expect, it } from "vitest";
import { clientIpFrom, userAgentFrom } from "./client-ip";

const headers = (entries: Record<string, string>) => new Headers(entries);

describe("clientIpFrom", () => {
  it("takes the first x-forwarded-for entry (the client, as set by Vercel)", () => {
    expect(clientIpFrom(headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe(
      "203.0.113.7",
    );
  });
  it("falls back to x-real-ip", () => {
    expect(clientIpFrom(headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
  });
  it("returns 'unknown' when no header is present", () => {
    expect(clientIpFrom(headers({}))).toBe("unknown");
  });
  it("caps oversized values", () => {
    expect(clientIpFrom(headers({ "x-forwarded-for": "1".repeat(500) })).length).toBe(64);
  });
});

describe("userAgentFrom", () => {
  it("truncates to 256 characters", () => {
    expect(userAgentFrom(headers({ "user-agent": "x".repeat(1000) }))?.length).toBe(256);
  });
  it("returns null when absent", () => {
    expect(userAgentFrom(headers({}))).toBeNull();
  });
});
