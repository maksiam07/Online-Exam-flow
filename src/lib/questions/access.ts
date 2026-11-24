import type { Prisma } from "@/generated/prisma/client";
import type { RoleName } from "@/lib/rbac/permissions";

/**
 * Who may see or change which question bank. Pure functions (no I/O) so the rules are
 * unit-tested; queries use `visibleBanksWhere` so the database enforces the same rules.
 *
 *  - A teacher manages (edits, imports into, deletes) only banks they own.
 *  - A teacher may *use* (view, copy questions from, later: draw exam questions from) their own
 *    banks and SHARED banks of subjects they teach.
 *  - Admins can view everything but author nothing. Students never see the bank.
 */

export type Actor = { id: string; role: RoleName };
export type BankRef = { ownerId: string; visibility: "PRIVATE" | "SHARED"; subjectId: string };

export function canManageBank(actor: Actor, bank: Pick<BankRef, "ownerId">): boolean {
  return actor.role === "TEACHER" && bank.ownerId === actor.id;
}

export function canUseBank(
  actor: Actor,
  bank: BankRef,
  taughtSubjectIds: readonly string[],
): boolean {
  if (actor.role === "ADMIN") return true;
  if (actor.role !== "TEACHER") return false;
  if (bank.ownerId === actor.id) return true;
  return bank.visibility === "SHARED" && taughtSubjectIds.includes(bank.subjectId);
}

/** The Prisma filter equivalent of `canUseBank`. */
export function visibleBanksWhere(actor: Actor): Prisma.QuestionBankWhereInput {
  if (actor.role === "ADMIN") return {};
  if (actor.role !== "TEACHER") return { id: { in: [] } };
  return {
    OR: [
      { ownerId: actor.id },
      { visibility: "SHARED", subject: { teachers: { some: { teacherId: actor.id } } } },
    ],
  };
}
