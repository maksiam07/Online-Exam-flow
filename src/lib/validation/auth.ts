import { z } from "zod";

/** Lowercased + trimmed so "Ana@Uni.edu " and "ana@uni.edu" are the same account. */
export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .pipe(z.email("Enter a valid email address"))
  .transform((value) => value.toLowerCase());

/** NIST SP 800-63B: length matters, composition rules do not. */
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters");

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Enter your full name")
  .max(100, "Name is too long");

export const loginSchema = z.object({
  email: emailSchema,
  // Login must not enforce the length policy (older passwords may predate it) but bounds input size.
  password: z.string().min(1, "Password is required").max(128, "Password is too long"),
  callbackUrl: z.string().max(512).optional(),
});
export type LoginInput = z.input<typeof loginSchema>;

/** Who may sign up on their own. Admins are never self-registered. */
export const SIGNUP_ROLES = ["STUDENT", "TEACHER"] as const;
export type SignupRole = (typeof SIGNUP_ROLES)[number];

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    role: z.enum(SIGNUP_ROLES, { error: "Choose student or teacher" }).default("STUDENT"),
    /** The student's batch (a group id). Teachers have none; "" means not chosen. */
    groupId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .transform((v) => (v.role === "TEACHER" ? { ...v, groupId: undefined } : v));
export type RegisterInput = z.input<typeof registerSchema>;

export const emailOnlySchema = z.object({ email: emailSchema });
export type EmailOnlyInput = z.input<typeof emailOnlySchema>;

export const tokenSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{43}$/, "This link is invalid");

export const resetPasswordSchema = z
  .object({
    token: tokenSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password different from the current one",
  });
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
