import type * as ReactModule from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Mocks: the session (Auth.js), the database and Next's redirect ──────────────
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@/lib/auth/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/server/db", () => ({ db: { user: { findUnique: mocks.findUnique } } }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
// React's request-scoped cache is a no-op outside a server render; make that explicit.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof ReactModule>()),
  cache: <T>(fn: T) => fn,
}));

const { authorizeRequest, getCurrentUser, requirePermission, requireRole, requireUser } =
  await import("./guards");

type Role = "ADMIN" | "TEACHER" | "STUDENT";

function signIn(
  role: Role,
  overrides: Partial<{
    sessionVersion: number;
    dbRole: Role;
    status: string;
    verified: boolean;
  }> = {},
) {
  mocks.auth.mockResolvedValue({ user: { id: "u1", role, sessionVersion: 1 } });
  mocks.findUnique.mockResolvedValue({
    id: "u1",
    name: "Test User",
    email: "user@examflow.test",
    status: overrides.status ?? "ACTIVE",
    sessionVersion: overrides.sessionVersion ?? 1,
    emailVerifiedAt: overrides.verified === false ? null : new Date(),
    role: { name: overrides.dbRole ?? role },
  });
}

function signOut() {
  mocks.auth.mockResolvedValue(null);
}

beforeEach(() => {
  mocks.auth.mockReset();
  mocks.findUnique.mockReset();
});

describe("getCurrentUser", () => {
  it("returns null without a session and never queries the database", async () => {
    signOut();
    await expect(getCurrentUser()).resolves.toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("ignores a malformed session payload", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "u1", role: "SUPERUSER", sessionVersion: 1 } });
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("returns the user for a valid session", async () => {
    signIn("TEACHER");
    await expect(getCurrentUser()).resolves.toMatchObject({ id: "u1", role: "TEACHER" });
  });
});

describe("requireUser / requireRole (pages)", () => {
  it("redirects anonymous visitors to the login page", async () => {
    signOut();
    await expect(requireUser()).rejects.toThrow("REDIRECT:/login");
  });

  it("explains why when a session was revoked", async () => {
    signIn("TEACHER", { sessionVersion: 2 });
    await expect(requireUser()).rejects.toThrow("REDIRECT:/login?reason=session_revoked");
  });

  it("signs out suspended users", async () => {
    signIn("STUDENT", { status: "SUSPENDED" });
    await expect(requireUser()).rejects.toThrow("REDIRECT:/login?reason=suspended");
  });

  it("lets the right role through", async () => {
    signIn("ADMIN");
    await expect(requireRole("ADMIN")).resolves.toMatchObject({ role: "ADMIN" });
  });

  it("sends other roles to their own dashboard", async () => {
    signIn("STUDENT");
    await expect(requireRole("ADMIN")).rejects.toThrow("REDIRECT:/student");
    signIn("TEACHER");
    await expect(requireRole("ADMIN", "STUDENT")).rejects.toThrow("REDIRECT:/teacher");
  });

  it("does not trust a stale token role after a role change", async () => {
    signIn("ADMIN", { dbRole: "STUDENT" });
    await expect(requireRole("ADMIN")).rejects.toThrow("REDIRECT:/login?reason=session_revoked");
  });

  it("checks permissions", async () => {
    signIn("TEACHER");
    await expect(requirePermission("exam:write")).resolves.toMatchObject({ role: "TEACHER" });
    await expect(requirePermission("user:manage")).rejects.toThrow("REDIRECT:/teacher");
  });
});

describe("authorizeRequest (Server Actions / Route Handlers)", () => {
  it("returns UNAUTHENTICATED instead of redirecting", async () => {
    signOut();
    await expect(authorizeRequest({ permission: "exam:take" })).resolves.toMatchObject({
      ok: false,
      reason: "UNAUTHENTICATED",
    });
  });

  it("returns FORBIDDEN for the wrong role", async () => {
    signIn("STUDENT");
    await expect(authorizeRequest({ permission: "question:write" })).resolves.toMatchObject({
      ok: false,
      reason: "FORBIDDEN",
    });
  });

  it("returns the user when allowed", async () => {
    signIn("STUDENT");
    await expect(authorizeRequest({ permission: "exam:take" })).resolves.toMatchObject({
      ok: true,
      user: { id: "u1", role: "STUDENT" },
    });
  });
});
