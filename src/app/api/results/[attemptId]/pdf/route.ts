import { renderResultPdf, type ResultSlip } from "@/features/results/pdf/result-document";
import { getAttemptReviewForTeacher, getStudentResult } from "@/features/results/queries";
import { getSetting } from "@/features/settings/settings";
import { formatReadable } from "@/lib/datetime-zone";
import type { ReviewItem } from "@/lib/results/review";
import { authorizeRequest } from "@/lib/rbac/guards";
import { limitDownloads } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/db";
import { attachmentHeaders, authErrorStatus, jsonError } from "@/lib/server/http";

export const maxDuration = 30;

function responseOf(item: ReviewItem): string {
  if (item.responseText !== null) return item.responseText;
  return item.options
    .filter((o) => o.selected)
    .map((o) => o.text)
    .join("; ");
}

function slipItems(items: readonly ReviewItem[]): NonNullable<ResultSlip["items"]> {
  return items.map((item, index) => ({
    number: index + 1,
    stem: item.stem,
    response: responseOf(item),
    awarded: item.awarded,
    marks: item.marks,
    outcome: item.outcome,
    feedback: item.feedback,
  }));
}

/**
 * GET — a PDF result slip. Students get their own attempt only once results are released, and
 * only the parts their exam's review policy allows. Teachers (own exams) and admins get any
 * finished attempt. The answer key is never included.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/results/[attemptId]/pdf">,
): Promise<Response> {
  const authz = await authorizeRequest();
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);
  const { user } = authz;
  const limited = await limitDownloads(user.id);
  if (limited) return limited;
  const { attemptId } = await ctx.params;
  const now = new Date();
  const timeZone = await getSetting("app.timezone");
  const when = (d: Date | null) => (d ? formatReadable(d, timeZone) : "—");
  const notFound = () => jsonError(404, "Result not found.");

  let slip: ResultSlip;
  if (user.role === "STUDENT") {
    const data = await getStudentResult(user.id, attemptId, now);
    if (!data || !data.result || data.attempt.status === "IN_PROGRESS") return notFound();
    slip = {
      examTitle: data.exam.title,
      subject: `${data.exam.subject.code} — ${data.exam.subject.name}`,
      studentName: user.name,
      studentEmail: user.email,
      attemptNo: data.attempt.attemptNo,
      startedAt: when(data.attempt.startedAt),
      submittedAt: when(data.attempt.submittedAt),
      timedOut: data.attempt.submitReason === "TIMEOUT",
      score: data.result.score,
      maxScore: data.result.maxScore,
      percentage: data.result.percentage,
      passMarks: data.exam.passMarks,
      passed: data.result.passed,
      provisional: data.result.status === "PROVISIONAL",
      counts: {
        correct: data.result.correctCount,
        incorrect: data.result.incorrectCount,
        unanswered: data.result.unansweredCount,
      },
      items: data.access.responses ? slipItems(data.items) : null,
      generatedAt: when(now),
    };
  } else {
    const head = await db.attempt.findUnique({
      where: { id: attemptId },
      select: { examId: true },
    });
    if (!head) return notFound();
    const data = await getAttemptReviewForTeacher(user, head.examId, attemptId, now);
    if (!data || !data.result || data.attempt.status === "IN_PROGRESS") return notFound();
    const exam = await db.exam.findUniqueOrThrow({
      where: { id: head.examId },
      select: { subject: { select: { code: true, name: true } } },
    });
    slip = {
      examTitle: data.exam.title,
      subject: `${exam.subject.code} — ${exam.subject.name}`,
      studentName: data.student.name,
      studentEmail: data.student.email,
      attemptNo: data.attempt.attemptNo,
      startedAt: when(data.attempt.startedAt),
      submittedAt: when(data.attempt.submittedAt),
      timedOut: data.attempt.submitReason === "TIMEOUT",
      score: data.result.score,
      maxScore: data.result.maxScore,
      percentage: data.result.percentage,
      passMarks: data.exam.passMarks,
      passed: data.result.passed,
      provisional: data.result.status === "PROVISIONAL",
      counts: {
        correct: data.result.correctCount,
        incorrect: data.result.incorrectCount,
        unanswered: data.result.unansweredCount,
      },
      items: slipItems(data.items),
      generatedAt: when(now),
    };
  }

  const bytes = await renderResultPdf(slip);
  const name = `result-${slip.examTitle.toLowerCase().slice(0, 40)}-attempt-${slip.attemptNo}.pdf`;
  return new Response(bytes, { headers: attachmentHeaders(name, "application/pdf", "inline") });
}
