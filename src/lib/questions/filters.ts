import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { SearchParams } from "@/lib/search-params";
import { visibleBanksWhere, type Actor } from "./access";
import { DIFFICULTIES, QUESTION_TYPES } from "./constants";

export const QUESTION_PAGE_SIZE = 20;

/** Empty strings from a GET form ("All") mean "no filter". */
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const firstValue = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const param = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => blankToUndefined(firstValue(v)), schema);

/** Lenient: any malformed parameter silently falls back to its default. */
export const questionFiltersSchema = z.object({
  q: param(z.string().trim().max(200).optional()).catch(undefined),
  bank: param(z.string().max(64).optional()).catch(undefined),
  topic: param(z.string().max(64).optional()).catch(undefined),
  type: param(z.enum(QUESTION_TYPES).optional()).catch(undefined),
  difficulty: param(z.enum(DIFFICULTIES).optional()).catch(undefined),
  status: param(z.enum(["active", "archived", "all"]).default("active")).catch("active"),
  owner: param(z.enum(["all", "mine", "shared"]).default("all")).catch("all"),
  page: param(z.coerce.number().int().min(1).max(10_000).default(1)).catch(1),
});

export type QuestionFilters = z.output<typeof questionFiltersSchema>;

export function parseQuestionFilters(params: SearchParams): QuestionFilters {
  return questionFiltersSchema.parse(params);
}

/** Every list/export query goes through this, so visibility rules can never be forgotten. */
export function questionWhere(actor: Actor, f: QuestionFilters): Prisma.QuestionWhereInput {
  const and: Prisma.QuestionWhereInput[] = [{ bank: visibleBanksWhere(actor) }];
  if (f.owner === "mine") and.push({ bank: { ownerId: actor.id } });
  if (f.owner === "shared") and.push({ bank: { ownerId: { not: actor.id } } });
  if (f.bank) and.push({ bankId: f.bank });
  if (f.topic) and.push({ topics: { some: { topicId: f.topic } } });
  if (f.type) and.push({ type: f.type });
  if (f.difficulty) and.push({ difficulty: f.difficulty });
  if (f.status === "active") and.push({ archived: false });
  if (f.status === "archived") and.push({ archived: true });
  if (f.q) and.push({ stem: { contains: f.q, mode: "insensitive" } });
  return { AND: and };
}

/** Builds a query string for links (pagination, export) that keeps the current filters. */
export function filtersToQuery(
  f: QuestionFilters,
  overrides: Partial<QuestionFilters> = {},
): string {
  const merged = { ...f, ...overrides };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === "") continue;
    if (key === "status" && value === "active") continue;
    if (key === "owner" && value === "all") continue;
    if (key === "page" && value === 1) continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
