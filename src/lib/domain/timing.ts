/**
 * Time rules for attempts. The server's clock is the only authority; the browser only
 * displays an estimate of it (corrected by the measured clock offset).
 */

/** Saves that arrive up to this long after the deadline are accepted (network latency). */
export const SAVE_GRACE_MS = 5_000;

/** deadline = min(startedAt + duration, exam end): a late starter gets only what is left. */
export function computeDeadline(startedAt: Date, durationMinutes: number, endsAt: Date): Date {
  const byDuration = startedAt.getTime() + durationMinutes * 60_000;
  return new Date(Math.min(byDuration, endsAt.getTime()));
}

export function remainingMs(deadline: Date, now: Date): number {
  return Math.max(0, deadline.getTime() - now.getTime());
}

/** Whether a write (answer save) received at `now` may still be accepted. */
export function acceptsWrites(deadline: Date, now: Date, graceMs: number = SAVE_GRACE_MS): boolean {
  return now.getTime() <= deadline.getTime() + graceMs;
}

/** Whether an attempt is definitely over and can be finalised without the student. */
export function isPastGrace(deadline: Date, now: Date, graceMs: number = SAVE_GRACE_MS): boolean {
  return !acceptsWrites(deadline, now, graceMs);
}

/**
 * Estimated (server − client) clock difference from one request: the server's timestamp is
 * assumed to have been taken halfway through the round trip.
 */
export function clockOffsetMs(
  clientSentAt: number,
  clientReceivedAt: number,
  serverNow: number,
): number {
  return Math.round(serverNow - (clientSentAt + clientReceivedAt) / 2);
}

/** 3725000 → "1:02:05"; 299000 → "04:59". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Minutes a student would get if they started now (less than the duration when late). */
export function availableMinutes(now: Date, durationMinutes: number, endsAt: Date): number {
  return Math.max(
    0,
    Math.floor((computeDeadline(now, durationMinutes, endsAt).getTime() - now.getTime()) / 60_000),
  );
}

/** Human-readable duration for reports: "45 s", "3 min 05 s", "1 h 02 min". */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, "0")} min`;
  if (minutes > 0) return `${minutes} min ${String(seconds).padStart(2, "0")} s`;
  return `${seconds} s`;
}
