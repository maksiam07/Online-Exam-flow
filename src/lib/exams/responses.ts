import { z } from "zod";
import type { QuestionType } from "@/lib/questions/constants";

/**
 * A student's answer as stored in Answer.response (jsonb). Numbers are kept as the raw text
 * the student typed; the grader parses them, so nothing is lost to float conversion.
 */
export const RESPONSE_LIMITS = { shortText: 200, essayText: 20_000, number: 40 } as const;

export const storedResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choice"), optionIds: z.array(z.string().min(1).max(64)).max(20) }),
  z.object({ kind: z.literal("text"), text: z.string().max(RESPONSE_LIMITS.essayText) }),
  z.object({ kind: z.literal("number"), value: z.string().max(RESPONSE_LIMITS.number) }),
]);

export type StoredResponse = z.infer<typeof storedResponseSchema>;

export function parseStoredResponse(value: unknown): StoredResponse | null {
  if (value === null || value === undefined) return null;
  const parsed = storedResponseSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function isAnswered(response: StoredResponse | null): boolean {
  if (!response) return false;
  switch (response.kind) {
    case "choice":
      return response.optionIds.length > 0;
    case "text":
      return response.text.trim().length > 0;
    case "number":
      return response.value.trim().length > 0;
  }
}

type QuestionShape = { type: QuestionType; optionIds: readonly string[] };
export type ResponseCheck =
  { ok: true; value: StoredResponse | null } | { ok: false; error: string };

/**
 * Validates a submitted response against the question it answers. Empty answers become
 * null ("not answered"). Option ids must belong to the question, so a tampered request
 * cannot reference another question's options.
 */
export function validateResponse(question: QuestionShape, raw: unknown): ResponseCheck {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  const parsed = storedResponseSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Malformed answer." };
  const response = parsed.data;

  switch (question.type) {
    case "SINGLE_CHOICE":
    case "TRUE_FALSE":
    case "MULTIPLE_CHOICE": {
      if (response.kind !== "choice") return { ok: false, error: "Expected a choice." };
      const unique = [...new Set(response.optionIds)];
      if (unique.length !== response.optionIds.length)
        return { ok: false, error: "Duplicate option." };
      if (question.type !== "MULTIPLE_CHOICE" && unique.length > 1) {
        return { ok: false, error: "Only one option may be selected." };
      }
      if (!unique.every((id) => question.optionIds.includes(id)))
        return { ok: false, error: "Unknown option." };
      return {
        ok: true,
        value: unique.length === 0 ? null : { kind: "choice", optionIds: unique },
      };
    }
    case "SHORT_ANSWER":
    case "ESSAY": {
      if (response.kind !== "text") return { ok: false, error: "Expected text." };
      const max =
        question.type === "SHORT_ANSWER" ? RESPONSE_LIMITS.shortText : RESPONSE_LIMITS.essayText;
      if (response.text.length > max)
        return { ok: false, error: `Answer is longer than ${max} characters.` };
      return { ok: true, value: response.text.trim() === "" ? null : response };
    }
    case "NUMERIC": {
      if (response.kind !== "number") return { ok: false, error: "Expected a number." };
      if (!/^[\d\s.,eE+\-]*$/.test(response.value))
        return { ok: false, error: "Only digits, sign and decimal point are allowed." };
      return {
        ok: true,
        value:
          response.value.trim() === "" ? null : { kind: "number", value: response.value.trim() },
      };
    }
  }
}
