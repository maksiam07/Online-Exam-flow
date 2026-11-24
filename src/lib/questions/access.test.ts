import { describe, expect, it } from "vitest";
import { canManageBank, canUseBank, visibleBanksWhere, type Actor, type BankRef } from "./access";

const teacher: Actor = { id: "t1", role: "TEACHER" };
const otherTeacher: Actor = { id: "t2", role: "TEACHER" };
const admin: Actor = { id: "a1", role: "ADMIN" };
const student: Actor = { id: "s1", role: "STUDENT" };

const privateBank: BankRef = { ownerId: "t1", visibility: "PRIVATE", subjectId: "db" };
const sharedBank: BankRef = { ownerId: "t1", visibility: "SHARED", subjectId: "db" };

describe("canManageBank", () => {
  it("only the owning teacher may manage a bank", () => {
    expect(canManageBank(teacher, privateBank)).toBe(true);
    expect(canManageBank(otherTeacher, sharedBank)).toBe(false);
  });
  it("admins and students never manage banks", () => {
    expect(canManageBank({ id: "t1", role: "ADMIN" }, privateBank)).toBe(false);
    expect(canManageBank({ id: "t1", role: "STUDENT" }, privateBank)).toBe(false);
  });
});

describe("canUseBank", () => {
  it("owner can always use their bank", () => {
    expect(canUseBank(teacher, privateBank, [])).toBe(true);
  });
  it("other teachers can use SHARED banks of subjects they teach", () => {
    expect(canUseBank(otherTeacher, sharedBank, ["db"])).toBe(true);
  });
  it("but not SHARED banks of other subjects", () => {
    expect(canUseBank(otherTeacher, sharedBank, ["calculus"])).toBe(false);
  });
  it("and never PRIVATE banks", () => {
    expect(canUseBank(otherTeacher, privateBank, ["db"])).toBe(false);
  });
  it("admins can view all banks, students none", () => {
    expect(canUseBank(admin, privateBank, [])).toBe(true);
    expect(canUseBank(student, sharedBank, ["db"])).toBe(false);
  });
});

describe("visibleBanksWhere", () => {
  it("matches canUseBank for teachers", () => {
    expect(visibleBanksWhere(teacher)).toEqual({
      OR: [
        { ownerId: "t1" },
        { visibility: "SHARED", subject: { teachers: { some: { teacherId: "t1" } } } },
      ],
    });
  });
  it("is unrestricted for admins and impossible for students", () => {
    expect(visibleBanksWhere(admin)).toEqual({});
    expect(visibleBanksWhere(student)).toEqual({ id: { in: [] } });
  });
});
