import { timingSafeEqual } from "node:crypto";
import { finalizeExpiredAttempts } from "@/features/attempts/attempt-service";
import { ensureResults } from "@/features/grading/grading-service";
import { deleteUnusedQuestionImages } from "@/features/questions/image-service";
import {
  deliverNotificationEmails,
  notifyAutomaticReleases,
  notifyExamsStartingSoon,
} from "@/features/notifications/notification-service";
import { getEnv } from "@/lib/env";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { jsonError } from "@/lib/server/http";
import { pruneRateLimitBuckets } from "@/lib/server/rate-limit";

export const maxDuration = 60;

function authorized(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type Step = { name: string; run: () => Promise<unknown> };

/**
 * Daily housekeeping, called by Vercel Cron with `Authorization: Bearer $CRON_SECRET`.
 * Correctness never depends on it (attempts close lazily, results grade when viewed); it is
 * the backup for attempts nobody looks at, plus reminders and email retries. Each step runs
 * on its own, so one failure does not stop the rest.
 */
export async function GET(request: Request): Promise<Response> {
  const { CRON_SECRET } = getEnv();
  if (!CRON_SECRET) return jsonError(503, "CRON_SECRET is not configured.");
  if (!authorized(request, CRON_SECRET)) return jsonError(401, "Unauthorized.");

  const now = new Date();
  const created: string[] = [];
  const steps: Step[] = [
    { name: "closedExpiredAttempts", run: () => finalizeExpiredAttempts(db, {}, now) },
    { name: "gradedMissingResults", run: () => ensureResults(db, {}) },
    {
      name: "startingSoonNotices",
      run: async () => {
        const ids = await notifyExamsStartingSoon(db, now);
        created.push(...ids);
        return ids.length;
      },
    },
    {
      name: "resultsAvailableNotices",
      run: async () => {
        const ids = await notifyAutomaticReleases(db, now);
        created.push(...ids);
        return ids.length;
      },
    },
    // Today's new notices first, then the retry of older pending or failed emails.
    { name: "emails", run: () => deliverNotificationEmails(db, { ids: created, now }) },
    { name: "emailRetries", run: () => deliverNotificationEmails(db, { now, limit: 1000 }) },
    { name: "prunedRateLimitBuckets", run: () => pruneRateLimitBuckets(now) },
    {
      name: "prunedAuthTokens",
      run: async () =>
        (
          await db.authToken.deleteMany({
            where: { expiresAt: { lt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
          })
        ).count,
    },
    { name: "deletedUnusedImages", run: () => deleteUnusedQuestionImages(now) },
  ];

  const summary: Record<string, unknown> = {};
  let failed = 0;
  for (const step of steps) {
    try {
      summary[step.name] = await step.run();
    } catch (error) {
      failed++;
      summary[step.name] = { error: error instanceof Error ? error.message : String(error) };
      console.error(`[cron] ${step.name} failed`, error);
    }
  }

  await audit({
    action: "system.cron",
    entityType: "System",
    metadata: JSON.parse(JSON.stringify(summary)),
  });
  return Response.json(
    { ok: failed === 0, ranAt: now.toISOString(), ...summary },
    { status: failed === 0 ? 200 : 500, headers: { "Cache-Control": "no-store" } },
  );
}
