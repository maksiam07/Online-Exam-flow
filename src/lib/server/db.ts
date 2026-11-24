import "server-only";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";
import { READ_OPERATIONS, withRetry } from "./db-retry";

/**
 * One Prisma client per server instance. In development the module is re-evaluated on
 * every hot reload, so the client is parked on globalThis to avoid exhausting connections.
 * The Neon adapter talks to the *pooled* endpoint, which is the serverless-safe setup.
 *
 * Read-only model operations are retried on transient connection errors (a Neon compute
 * waking up, a dropped WebSocket); writes are never repeated automatically.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  const env = getEnv();
  const adapter = new PrismaNeon({
    connectionString: env.DATABASE_URL,
    // Fail fast instead of hanging on a connection that will not come; the retry takes over.
    connectionTimeoutMillis: 10_000,
  });
  const base = new PrismaClient({
    adapter,
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
  const resilient = base.$extends({
    name: "retry-transient-reads",
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (!READ_OPERATIONS.has(operation)) return query(args);
          return withRetry(() => query(args), {
            onRetry: (error, attempt) =>
              console.warn(
                `[db] retrying ${model}.${operation} (attempt ${attempt + 1}) after a connection error:`,
                error instanceof Error ? error.message : error,
              ),
          });
        },
      },
    },
  });
  // The extension adds behaviour, not API, so the client keeps the plain PrismaClient type
  // that services (which also accept transaction clients) are written against.
  return resilient as unknown as PrismaClient;
}

export const db: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
