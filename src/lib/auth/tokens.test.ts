import { describe, expect, it } from "vitest";
import { TOKEN_TTL_MS, generateToken, hashToken, tokenExpiry, tokenState } from "./tokens";

describe("auth tokens", () => {
  it("generates 256-bit URL-safe tokens and stores only their SHA-256", () => {
    const { token, tokenHash } = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash).toBe(hashToken(token));
    expect(tokenHash).not.toContain(token);
  });

  it("never repeats a token", () => {
    const seen = new Set(Array.from({ length: 200 }, () => generateToken().token));
    expect(seen.size).toBe(200);
  });

  it("hashes deterministically", () => {
    expect(hashToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("uses a short life for password resets and a day for verification", () => {
    expect(TOKEN_TTL_MS.PASSWORD_RESET).toBe(60 * 60 * 1000);
    expect(TOKEN_TTL_MS.EMAIL_VERIFICATION).toBe(24 * 60 * 60 * 1000);
    const now = new Date("2026-11-24T10:00:00Z");
    expect(tokenExpiry("PASSWORD_RESET", now).toISOString()).toBe("2026-11-24T11:00:00.000Z");
  });

  describe("tokenState", () => {
    const now = new Date("2026-11-24T10:00:00Z");
    it("is valid before expiry", () => {
      expect(tokenState({ expiresAt: new Date("2026-11-24T10:00:01Z"), usedAt: null }, now)).toBe(
        "valid",
      );
    });
    it("is expired exactly at expiry", () => {
      expect(tokenState({ expiresAt: now, usedAt: null }, now)).toBe("expired");
    });
    it("reports used before expired", () => {
      expect(
        tokenState({ expiresAt: new Date("2020-01-01"), usedAt: new Date("2020-01-01") }, now),
      ).toBe("used");
    });
  });
});
