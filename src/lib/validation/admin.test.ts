import { describe, expect, it } from "vitest";
import {
  auditFiltersSchema,
  createUserSchema,
  settingsSchema,
  subjectSchema,
  userFiltersSchema,
} from "./admin";

describe("admin validation", () => {
  it("normalises new users", () => {
    const parsed = createUserSchema.parse({
      name: "  Dr Rahman ",
      email: " Rahman@Uni.EDU ",
      role: "TEACHER",
    });
    expect(parsed).toEqual({ name: "Dr Rahman", email: "rahman@uni.edu", role: "TEACHER" });
    expect(createUserSchema.safeParse({ name: "X Y", email: "a@b.co", role: "ROOT" }).success).toBe(
      false,
    );
  });

  it("upper-cases subject codes and rejects odd ones", () => {
    expect(subjectSchema.parse({ code: "cse-301", name: "Databases" }).code).toBe("CSE-301");
    expect(subjectSchema.safeParse({ code: "1CSE", name: "Databases" }).success).toBe(false);
    expect(subjectSchema.parse({ code: "MAT1", name: "Maths", description: "" }).description).toBe(
      undefined,
    );
  });

  it("only accepts real time zones in settings", () => {
    expect(
      settingsSchema.safeParse({
        selfRegistration: true,
        timezone: "Asia/Dhaka",
        emailEnabled: true,
      }).success,
    ).toBe(true);
    expect(
      settingsSchema.safeParse({
        selfRegistration: true,
        timezone: "Mars/Base",
        emailEnabled: true,
      }).success,
    ).toBe(false);
  });

  it("drops invalid list filters instead of failing", () => {
    expect(userFiltersSchema.parse({ q: "ana", role: "WIZARD", status: "ACTIVE" })).toEqual({
      q: "ana",
      role: undefined,
      status: "ACTIVE",
    });
    expect(auditFiltersSchema.parse({ area: "exam", from: "2026-11-01", to: "yesterday" })).toEqual(
      { area: "exam", actor: undefined, entity: undefined, from: "2026-11-01", to: undefined },
    );
  });
});
