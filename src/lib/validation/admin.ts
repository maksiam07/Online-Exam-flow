import { z } from "zod";
import { isValidTimeZone } from "@/lib/datetime-zone";
import { ROLES } from "@/lib/rbac/permissions";
import { emailSchema, nameSchema } from "./auth";

export const roleSchema = z.enum(ROLES);

export const createUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  role: roleSchema,
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const subjectSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z][A-Za-z0-9-]{1,19}$/, "2–20 letters, digits or - (e.g. CSE201)")
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Name the subject (at least 2 characters)").max(120),
  description: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v ? v : undefined)),
});
export type SubjectInput = z.input<typeof subjectSchema>;

export const idListSchema = z.array(z.string().min(1).max(64)).max(500);

export const settingsSchema = z.object({
  selfRegistration: z.boolean(),
  timezone: z.string().trim().min(1).max(64).refine(isValidTimeZone, "Choose a valid time zone"),
  emailEnabled: z.boolean(),
});
export type SettingsInput = z.input<typeof settingsSchema>;

export const USER_STATUS_FILTERS = ["ACTIVE", "SUSPENDED", "UNVERIFIED"] as const;

/** Query-string filters of the user list; anything invalid falls back to "no filter". */
export const userFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  role: roleSchema.optional().catch(undefined),
  status: z.enum(USER_STATUS_FILTERS).optional().catch(undefined),
});
export type UserFilters = z.output<typeof userFiltersSchema>;

/** Groups of audit actions offered as a filter (the part before the dot). */
export const AUDIT_AREAS = [
  "auth",
  "user",
  "subject",
  "group",
  "bank",
  "topic",
  "question",
  "exam",
  "attempt",
  "answer",
  "result",
  "analytics",
  "settings",
  "system",
] as const;

const dateParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);

export const auditFiltersSchema = z.object({
  area: z.enum(AUDIT_AREAS).optional().catch(undefined),
  actor: z.string().trim().max(100).optional().catch(undefined),
  entity: z.string().trim().max(64).optional().catch(undefined),
  from: dateParam,
  to: dateParam,
});
export type AuditFilters = z.output<typeof auditFiltersSchema>;
