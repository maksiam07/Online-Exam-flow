import type { Prisma } from "@/generated/prisma/client";

export type LockedAttempt = {
  id: string;
  status: string;
  studentId: string;
  examId: string;
  deadlineAt: Date;
  startedAt: Date;
};

/**
 * Takes the attempt's row lock for the rest of the transaction. Every state change on an
 * attempt (save, submit, finalise, grade) goes through this, so they never interleave.
 */
export async function lockAttempt(
  tx: Prisma.TransactionClient,
  attemptId: string,
): Promise<LockedAttempt | null> {
  const rows = await tx.$queryRaw<LockedAttempt[]>`
    SELECT id, status, "studentId", "examId", "deadlineAt", "startedAt"
    FROM "Attempt" WHERE id = ${attemptId} FOR UPDATE`;
  return rows[0] ?? null;
}
