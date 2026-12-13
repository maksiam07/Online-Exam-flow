import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  emailSchema,
  loginSchema,
  passwordSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
} from "./auth";

describe("emailSchema", () => {
  it("trims and lowercases", () => {
    expect(emailSchema.parse("  Ana.Silva@Uni.EDU ")).toBe("ana.silva@uni.edu");
  });
  it.each(["", "not-an-email", "a@", "@b.com", "a b@c.com"])("rejects %j", (value) => {
    expect(emailSchema.safeParse(value).success).toBe(false);
  });
});

describe("passwordSchema (NIST 800-63B length rules)", () => {
  it.each([
    ["1234567", false],
    ["12345678", true],
    ["a".repeat(128), true],
    ["a".repeat(129), false],
  ])("%j → %s", (value, ok) => {
    expect(passwordSchema.safeParse(value).success).toBe(ok);
  });
  it("does not force composition rules", () => {
    expect(passwordSchema.safeParse("all lowercase words here").success).toBe(true);
  });
});

describe("registerSchema", () => {
  const base = {
    name: "Ana Silva",
    email: "ana@uni.edu",
    password: "long enough",
    confirmPassword: "long enough",
  };
  it("accepts a valid sign-up", () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
  });
  it("flags mismatched confirmation on the confirm field", () => {
    const result = registerSchema.safeParse({ ...base, confirmPassword: "different" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });
  it("rejects a one-letter name", () => {
    expect(registerSchema.safeParse({ ...base, name: "A" }).success).toBe(false);
  });
  it("signs up a student by default, with an optional batch", () => {
    const student = registerSchema.parse(base);
    expect(student.role).toBe("STUDENT");
    expect(student.groupId).toBeUndefined();
    expect(registerSchema.parse({ ...base, groupId: " g1 " }).groupId).toBe("g1");
    expect(registerSchema.parse({ ...base, groupId: "" }).groupId).toBeUndefined();
  });
  it("lets teachers sign up, never with a batch", () => {
    const teacher = registerSchema.parse({ ...base, role: "TEACHER", groupId: "g1" });
    expect(teacher.role).toBe("TEACHER");
    expect(teacher.groupId).toBeUndefined();
  });
  it("never lets anyone sign up as an admin", () => {
    const result = registerSchema.safeParse({ ...base, role: "ADMIN" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["role"]);
  });
});

describe("loginSchema", () => {
  it("does not apply the new-password policy to existing passwords", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(true);
  });
  it("bounds the password length to stop hash-DoS", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x".repeat(129) }).success).toBe(
      false,
    );
  });
});

describe("tokenSchema / resetPasswordSchema", () => {
  const token = "A".repeat(43);
  it("accepts a well-formed token", () => {
    expect(tokenSchema.safeParse(token).success).toBe(true);
  });
  it.each(["", "short", "A".repeat(44), `${"A".repeat(42)}!`])("rejects %j", (value) => {
    expect(tokenSchema.safeParse(value).success).toBe(false);
  });
  it("requires matching new passwords", () => {
    expect(
      resetPasswordSchema.safeParse({
        token,
        password: "new password",
        confirmPassword: "new passw0rd",
      }).success,
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("rejects reusing the current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "same password",
      newPassword: "same password",
      confirmPassword: "same password",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((i) => i.path[0] === "newPassword")).toBe(true);
  });
});
