/**
 * Resilience for a serverless Postgres connection (Neon): computes scale to zero, connections
 * get recycled and WebSockets drop. Such errors are transient — the same query succeeds a
 * moment later on a fresh connection. Pure helpers so the policy is unit-tested; the Prisma
 * client in `db.ts` applies them to read-only operations only (a write is never repeated,
 * because it might have been applied before the connection failed).
 */

/** Prisma error codes for "could not reach / lost the database" (not query errors). */
const TRANSIENT_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);

const TRANSIENT_MESSAGES = [
  /connection terminated/i,
  /connection (?:was )?closed/i,
  /terminating connection/i, // e.g. compute restart or scale-down
  /server closed the connection/i,
  /econnreset|econnrefused|etimedout|epipe/i,
  /socket hang up/i,
  /websocket/i,
  /errorevent/i,
  /fetch failed/i,
  /timeout exceeded when trying to connect/i,
  /too many (?:connections|clients)/i,
  /can't reach database server/i,
];

function messageOf(error: unknown): string {
  if (error instanceof Error) return `${error.name} ${error.message}`;
  if (typeof error === "object" && error !== null) {
    const { type, message } = error as { type?: unknown; message?: unknown };
    return `${String(type ?? "")} ${String(message ?? "")}`;
  }
  return String(error);
}

export function isTransientDbError(error: unknown): boolean {
  if (typeof error === "object" && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && TRANSIENT_CODES.has(code)) return true;
    const cause = (error as { cause?: unknown }).cause;
    if (cause && cause !== error && isTransientDbError(cause)) return true;
  }
  const message = messageOf(error);
  return TRANSIENT_MESSAGES.some((pattern) => pattern.test(message));
}

export type RetryOptions = {
  /** Delays before each retry, in ms; its length is the number of retries. */
  delaysMs?: readonly number[];
  isRetryable?: (error: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (error: unknown, attempt: number) => void;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `fn`, retrying transient failures with the given back-off (default 150 ms, 600 ms). */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const delays = options.delaysMs ?? [150, 600];
  const retryable = options.isRetryable ?? isTransientDbError;
  const sleep = options.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= delays.length || !retryable(error)) throw error;
      options.onRetry?.(error, attempt + 1);
      await sleep(delays[attempt]!);
    }
  }
}

/** Prisma model operations that only read, and are therefore safe to repeat. */
export const READ_OPERATIONS: ReadonlySet<string> = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);
