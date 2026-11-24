import { connection } from "next/server";
import { db } from "@/lib/server/db";

/** Liveness + database check, used by smoke tests after deployment. */
export async function GET() {
  // Always run at request time: never let the build prerender (and freeze) a health answer.
  await connection();
  const started = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json(
      { status: "ok", database: "ok", latencyMs: Date.now() - started },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { status: "degraded", database: "unreachable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
