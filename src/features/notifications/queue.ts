import "server-only";
import { after } from "next/server";
import { db } from "@/lib/server/db";
import { deliverNotificationEmails } from "./notification-service";

/**
 * Runs a notification producer *after* the response has been sent (Next.js `after`, which on
 * Vercel keeps the function alive until it finishes), then emails what it created. The user's
 * action never waits for, or fails because of, notifications; the daily cron retries emails.
 */
export function notifyAfterResponse(
  label: string,
  produce: (now: Date) => Promise<string[]>,
): void {
  const now = new Date();
  after(async () => {
    try {
      const ids = await produce(now);
      if (ids.length > 0) await deliverNotificationEmails(db, { ids });
    } catch (error) {
      console.error(`[notifications] ${label} failed`, error);
    }
  });
}
