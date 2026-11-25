import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  AUTH_SECRET: "x".repeat(32),
};

describe("parseServerEnv", () => {
  it("defaults to printing emails and to localhost links", () => {
    const env = parseServerEnv(base);
    expect(env.EMAIL_PROVIDER).toBe("console");
    expect(env.appUrl).toBe("http://localhost:3000");
    expect(env.emailFrom).toBe("ExamFlow <no-reply@examflow.test>");
  });

  it("uses the Vercel production domain when APP_URL is not set", () => {
    const env = parseServerEnv({ ...base, VERCEL_PROJECT_PRODUCTION_URL: "examflow.vercel.app" });
    expect(env.appUrl).toBe("https://examflow.vercel.app");
    expect(parseServerEnv({ ...base, APP_URL: "http://localhost:3001/" }).appUrl).toBe(
      "http://localhost:3001",
    );
  });

  it("configures Gmail SMTP by default and sends from the Gmail address", () => {
    const env = parseServerEnv({
      ...base,
      EMAIL_PROVIDER: "smtp",
      SMTP_USER: "teacher.school@gmail.com",
      SMTP_PASS: "abcd efgh ijkl mnop",
    });
    expect(env.SMTP_HOST).toBe("smtp.gmail.com");
    expect(env.SMTP_PORT).toBe(465);
    expect(env.SMTP_PASS).toBe("abcdefghijklmnop");
    expect(env.emailFrom).toBe("ExamFlow <teacher.school@gmail.com>");
  });

  it("keeps an explicit sender and custom server", () => {
    const env = parseServerEnv({
      ...base,
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "smtp.example.org",
      SMTP_PORT: "587",
      SMTP_USER: "mailer",
      SMTP_PASS: "secret",
      EMAIL_FROM: "Exams <exams@example.org>",
    });
    expect(env.SMTP_PORT).toBe(587);
    expect(env.emailFrom).toBe("Exams <exams@example.org>");
  });

  it("refuses SMTP without credentials and Resend without a key", () => {
    expect(() => parseServerEnv({ ...base, EMAIL_PROVIDER: "smtp" })).toThrow(
      /SMTP_USER is required[\s\S]*SMTP_PASS is required/,
    );
    expect(() =>
      parseServerEnv({
        ...base,
        EMAIL_PROVIDER: "smtp",
        SMTP_USER: "a@gmail.com",
        SMTP_PASS: "  ",
      }),
    ).toThrow(/SMTP_PASS is required/);
    expect(() => parseServerEnv({ ...base, EMAIL_PROVIDER: "resend" })).toThrow(/RESEND_API_KEY/);
  });

  it("treats empty values (as in .env.example) as not set", () => {
    const env = parseServerEnv({
      ...base,
      APP_URL: "",
      EMAIL_FROM: "",
      SMTP_HOST: "",
      SMTP_PORT: " ",
      RESEND_API_KEY: "",
      EMAIL_PROVIDER: "smtp",
      SMTP_USER: "teacher.school@gmail.com",
      SMTP_PASS: "abcd efgh ijkl mnop",
    });
    expect(env.appUrl).toBe("http://localhost:3000");
    expect(env.SMTP_HOST).toBe("smtp.gmail.com");
    expect(env.SMTP_PORT).toBe(465);
    expect(env.emailFrom).toBe("ExamFlow <teacher.school@gmail.com>");
    expect(() => parseServerEnv({ ...base, EMAIL_PROVIDER: "" })).not.toThrow();
  });

  it("rejects a short auth secret", () => {
    expect(() => parseServerEnv({ ...base, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
  });
});
