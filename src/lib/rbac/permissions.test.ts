import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  ROLE_HOME,
  ROLES,
  can,
  isProtectedPath,
  permissionsFor,
  requiredRoleForPath,
  type Permission,
} from "./permissions";

describe("permission matrix", () => {
  it("gives every permission to at least one role", () => {
    for (const roles of Object.values(PERMISSIONS)) expect(roles.length).toBeGreaterThan(0);
  });

  it.each<[Permission, boolean, boolean, boolean]>([
    // permission            admin  teacher student
    ["user:manage", true, false, false],
    ["subject:manage", true, false, false],
    ["settings:manage", true, false, false],
    ["audit:read", true, false, false],
    ["report:platform", true, false, false],
    ["group:manage", true, true, false],
    ["question:read", true, true, false],
    ["question:write", false, true, false],
    ["exam:read", true, true, false],
    ["exam:write", false, true, false],
    ["result:read", true, true, false],
    ["result:export", true, true, false],
    ["grading:manage", false, true, false],
    ["exam:take", false, false, true],
    ["result:read_own", false, false, true],
    ["profile:manage", true, true, true],
  ])("%s → admin:%s teacher:%s student:%s", (permission, admin, teacher, student) => {
    expect(can("ADMIN", permission)).toBe(admin);
    expect(can("TEACHER", permission)).toBe(teacher);
    expect(can("STUDENT", permission)).toBe(student);
  });

  it("never lets a student author or grade content", () => {
    const studentPermissions = permissionsFor("STUDENT");
    expect(studentPermissions).not.toContain("question:write");
    expect(studentPermissions).not.toContain("exam:write");
    expect(studentPermissions).not.toContain("grading:manage");
    expect(studentPermissions).not.toContain("result:read");
  });

  it("only allows students to take exams", () => {
    expect(ROLES.filter((role) => can(role, "exam:take"))).toEqual(["STUDENT"]);
  });

  it("has a home page for every role", () => {
    for (const role of ROLES) expect(ROLE_HOME[role]).toMatch(/^\/[a-z]+$/);
  });
});

describe("requiredRoleForPath", () => {
  it.each([
    ["/admin", "ADMIN"],
    ["/admin/users/123", "ADMIN"],
    ["/teacher", "TEACHER"],
    ["/teacher/exams/abc/edit", "TEACHER"],
    ["/student", "STUDENT"],
    ["/student/results/1", "STUDENT"],
    ["/attempt/xyz", "STUDENT"],
    ["/profile", null],
    ["/", null],
    ["/login", null],
    // Prefix look-alikes must not match.
    ["/administrator", null],
    ["/teachers", null],
    ["/studentship", null],
  ])("%s → %s", (path, expected) => {
    expect(requiredRoleForPath(path)).toBe(expected);
  });
});

describe("isProtectedPath", () => {
  it.each([
    ["/admin", true],
    ["/teacher/x", true],
    ["/attempt/1", true],
    ["/dashboard", true],
    ["/profile", true],
    ["/notifications", true],
    ["/", false],
    ["/login", false],
    ["/register", false],
    ["/verify-email", false],
    ["/reset-password", false],
  ])("%s → %s", (path, expected) => {
    expect(isProtectedPath(path)).toBe(expected);
  });
});
