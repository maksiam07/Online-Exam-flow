import { z } from "zod";
import { APP_NAME } from "@/lib/config";

/**
 * Server-side environment, validated once and cached.
 * Parsing is lazy so that importing this module (e.g. during type generation or in
 * unit tests of unrelated code) never crashes; the first real use does.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url({ message: "DATABASE_URL must be a Postgres connection URL" }),
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
    APP_URL: z.url().optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
    /**
     * console: print emails in the server log (development).
     * smtp: send through an SMTP server, e.g. Gmail with an App Password (no domain needed).
     * resend: send through Resend (needs a verified domain).
     */
    EMAIL_PROVIDER: z.enum(["console", "smtp", "resend"]).default("console"),
    EMAIL_FROM: z.string().min(3).optional(),
    RESEND_API_KEY: z.string().optional(),
    SMTP_HOST: z.string().min(1).default("smtp.gmail.com"),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_USER: z.string().optional(),
    // Gmail shows App Passwords in groups of four ("abcd efgh ijkl mnop"); spaces are not part of it.
    SMTP_PASS: z
      .string()
      .optional()
      .transform((v) => v?.replace(/\s+/g, "") || undefined),
    CRON_SECRET: z.string().min(16).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_PROVIDER === "resend" && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "RESEND_API_KEY is required when EMAIL_PROVIDER=resend",
      });
    }
    if (env.EMAIL_PROVIDER === "smtp") {
      for (const key of ["SMTP_USER", "SMTP_PASS"] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: `${key} is required when EMAIL_PROVIDER=smtp`,
          });
        }
      }
    }
  });

export type ServerEnv = z.infer<typeof envSchema> & {
  appUrl: string;
  /** Sender shown to recipients. With Gmail it must be the Gmail address itself. */
  emailFrom: string;
};

/** Validates a set of environment variables (exported for tests; the app uses `getEnv`). */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  // `KEY=""` (as in .env.example) means "not set": drop blanks so defaults and optional checks apply.
  const present = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ""),
  );
  const parsed = envSchema.safeParse(present);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${details}`);
  }
  const env = parsed.data;
  const appUrl = (
    env.APP_URL ??
    (env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  ).replace(/\/+$/, "");
  const emailFrom =
    env.EMAIL_FROM ??
    (env.EMAIL_PROVIDER === "smtp" && env.SMTP_USER
      ? `${APP_NAME} <${env.SMTP_USER}>`
      : `${APP_NAME} <no-reply@examflow.test>`);
  return { ...env, appUrl, emailFrom };
}

let cached: ServerEnv | undefined;

export function getEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
