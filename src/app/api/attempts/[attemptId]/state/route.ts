import { finalizeAttempt } from "@/features/attempts/attempt-service";
import { NO_STORE, authorizeStudentRequest } from "@/features/attempts/route-helpers";
import { isPastGrace } from "@/lib/domain/timing";
import { db } from "@/lib/server/db";
import { jsonError } from "@/lib/server/http";

/** Clock sync + status check (used when the tab regains focus or the network comes back). */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/attempts/[attemptId]/state">,
): Promise<Response> {
  const auth = await authorizeStudentRequest(request, { write: false });
  if (!auth.ok) return auth.response;
  const { attemptId } = await ctx.params;

  const now = new Date();
  const attempt = await db.attempt.findFirst({
    where: { id: attemptId, studentId: auth.user.id },
    select: { status: true, deadlineAt: true, examId: true },
  });
  if (!attempt) return jsonError(404, "Attempt not found.");

  let status: string = attempt.status;
  if (status === "IN_PROGRESS" && isPastGrace(attempt.deadlineAt, now)) {
    status = (await finalizeAttempt(db, attemptId, "TIMEOUT", now))?.status ?? status;
  }
  return Response.json(
    {
      status,
      serverNow: now.toISOString(),
      deadlineAt: attempt.deadlineAt.toISOString(),
      redirectTo: `/student/exams/${attempt.examId}`,
    },
    { headers: NO_STORE },
  );
}
