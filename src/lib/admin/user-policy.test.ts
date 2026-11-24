import { describe, expect, it } from "vitest";
import { canChangeRole, canSetStatus, type TargetAccount } from "./user-policy";

const teacher: TargetAccount = { id: "t", role: "TEACHER", status: "ACTIVE", hasActivity: false };
const admin: TargetAccount = { id: "a2", role: "ADMIN", status: "ACTIVE", hasActivity: false };

describe("canChangeRole", () => {
  it("allows changing a fresh account's role", () => {
    expect(
      canChangeRole({ actorId: "a1", target: teacher, newRole: "STUDENT", activeAdmins: 1 }),
    ).toEqual({ ok: true });
  });

  it("rejects no-op changes and changing your own role", () => {
    expect(
      canChangeRole({ actorId: "a1", target: teacher, newRole: "TEACHER", activeAdmins: 1 }).ok,
    ).toBe(false);
    expect(
      canChangeRole({
        actorId: "a2",
        target: admin,
        newRole: "TEACHER",
        activeAdmins: 3,
      }),
    ).toEqual({ ok: false, reason: "You cannot change your own role." });
  });

  it("protects the last active administrator", () => {
    const result = canChangeRole({
      actorId: "a1",
      target: admin,
      newRole: "TEACHER",
      activeAdmins: 1,
    });
    expect(result).toEqual({ ok: false, reason: "This is the only active administrator." });
    expect(
      canChangeRole({ actorId: "a1", target: admin, newRole: "TEACHER", activeAdmins: 2 }).ok,
    ).toBe(true);
  });

  it("refuses accounts that already own role-specific data", () => {
    const result = canChangeRole({
      actorId: "a1",
      target: { ...teacher, hasActivity: true },
      newRole: "STUDENT",
      activeAdmins: 1,
    });
    expect(result.ok).toBe(false);
  });
});

describe("canSetStatus", () => {
  it("suspends and reactivates other accounts", () => {
    expect(
      canSetStatus({ actorId: "a1", target: teacher, suspend: true, activeAdmins: 1 }).ok,
    ).toBe(true);
    expect(
      canSetStatus({
        actorId: "a1",
        target: { ...teacher, status: "SUSPENDED" },
        suspend: false,
        activeAdmins: 1,
      }).ok,
    ).toBe(true);
  });

  it("rejects self-suspension, no-ops and the last admin", () => {
    expect(canSetStatus({ actorId: "t", target: teacher, suspend: true, activeAdmins: 1 }).ok).toBe(
      false,
    );
    expect(
      canSetStatus({ actorId: "a1", target: teacher, suspend: false, activeAdmins: 1 }).ok,
    ).toBe(false);
    expect(canSetStatus({ actorId: "a1", target: admin, suspend: true, activeAdmins: 1 })).toEqual({
      ok: false,
      reason: "This is the only active administrator.",
    });
  });
});
