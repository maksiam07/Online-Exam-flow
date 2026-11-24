import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "./same-origin";

const h = (entries: Record<string, string>) => new Headers(entries);

describe("isSameOriginRequest", () => {
  it("accepts a same-origin browser request", () => {
    expect(
      isSameOriginRequest(
        h({ origin: "https://exam.app", host: "exam.app", "sec-fetch-site": "same-origin" }),
      ),
    ).toBe(true);
  });

  it("uses the forwarded host behind a proxy (Vercel)", () => {
    expect(
      isSameOriginRequest(
        h({ origin: "https://exam.app", host: "internal:3000", "x-forwarded-host": "exam.app" }),
      ),
    ).toBe(true);
  });

  it("rejects a cross-site origin", () => {
    expect(isSameOriginRequest(h({ origin: "https://evil.example", host: "exam.app" }))).toBe(
      false,
    );
  });

  it("rejects when the browser says the request is cross-site", () => {
    expect(
      isSameOriginRequest(
        h({ origin: "https://exam.app", host: "exam.app", "sec-fetch-site": "cross-site" }),
      ),
    ).toBe(false);
  });

  it("rejects requests without an Origin header", () => {
    expect(isSameOriginRequest(h({ host: "exam.app" }))).toBe(false);
  });

  it("rejects a malformed origin and port mismatches", () => {
    expect(isSameOriginRequest(h({ origin: "not a url", host: "exam.app" }))).toBe(false);
    expect(
      isSameOriginRequest(h({ origin: "http://localhost:3001", host: "localhost:3000" })),
    ).toBe(false);
  });
});
