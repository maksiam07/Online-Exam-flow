import { getExamResults } from "@/features/results/queries";
import { getSetting } from "@/features/settings/settings";
import { formatSortable } from "@/lib/datetime-zone";
import { tablesToXlsx, tableToCsv, type ExportSheet } from "@/lib/export/table";
import { authorizeRequest } from "@/lib/rbac/guards";
import { resultOutcome } from "@/lib/results/outcome";
import { limitDownloads } from "@/lib/server/rate-limit";
import { audit } from "@/lib/server/audit";
import { clientIpFrom, userAgentFrom } from "@/lib/server/client-ip";
import { attachmentHeaders, authErrorStatus, jsonError, todayStamp } from "@/lib/server/http";

const STATUS = { IN_PROGRESS: "in progress", SUBMITTED: "submitted", EXPIRED: "time ran out" };
const EXPORT_OUTCOME = { PASSED: "pass", NOT_PASSED: "fail", WAITING: "waiting for marking" };

/** GET ?format=csv|xlsx — every attempt of the exam with its score (teacher: own exams; admin: all). */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/exams/[examId]/results/export">,
): Promise<Response> {
  const authz = await authorizeRequest({ permission: "result:export" });
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);
  const limited = await limitDownloads(authz.user.id);
  if (limited) return limited;
  const { examId } = await ctx.params;
  const now = new Date();
  const data = await getExamResults(authz.user, examId, now);
  if (!data) return jsonError(404, "Exam not found.");

  const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const timeZone = await getSetting("app.timezone");
  const time = (d: Date | null) => (d ? formatSortable(d, timeZone) : "");

  const sheet: ExportSheet = {
    name: "Results",
    columns: [
      { key: "student", header: "Student", width: 24 },
      { key: "email", header: "Email", width: 30 },
      { key: "attempt", header: "Attempt", width: 9 },
      { key: "status", header: "Status", width: 13 },
      { key: "started", header: `Started (${timeZone})`, width: 18 },
      { key: "submitted", header: `Finished (${timeZone})`, width: 18 },
      { key: "minutes", header: "Minutes taken", width: 9 },
      { key: "score", header: "Score" },
      { key: "max", header: "Out of" },
      { key: "percentage", header: "Percentage" },
      { key: "outcome", header: "Outcome", width: 11 },
      { key: "final", header: "Final", width: 8 },
      { key: "correct", header: "Correct", width: 9 },
      { key: "incorrect", header: "Incorrect", width: 9 },
      { key: "unanswered", header: "Unanswered", width: 11 },
      { key: "toGrade", header: "Answers to grade", width: 10 },
      { key: "flags", header: "Integrity events", width: 10 },
    ],
    rows: data.rows.map((row) => ({
      student: row.student.name,
      email: row.student.email,
      attempt: row.attemptNo,
      status: STATUS[row.status],
      started: time(row.startedAt),
      submitted: time(row.submittedAt),
      minutes: row.submittedAt
        ? Math.round((row.submittedAt.getTime() - row.startedAt.getTime()) / 6000) / 10
        : null,
      score: row.result ? Number(row.result.score) : null,
      max: row.result ? Number(row.result.maxScore) : null,
      percentage: row.result ? Number(row.result.percentage) : null,
      outcome: row.result ? EXPORT_OUTCOME[resultOutcome(row.result)] : "",
      final: row.result ? row.result.status === "FINAL" : null,
      correct: row.result?.correctCount ?? null,
      incorrect: row.result?.incorrectCount ?? null,
      unanswered: row.result?.unansweredCount ?? null,
      toGrade: row.pendingAnswers,
      flags: row.flagCount,
    })),
  };

  await audit({
    actorId: authz.user.id,
    action: "result.export",
    entityType: "Exam",
    entityId: data.exam.id,
    metadata: { format, rows: sheet.rows.length },
    ip: clientIpFrom(request.headers),
    userAgent: userAgentFrom(request.headers),
  });

  const name = `results-${data.exam.title.toLowerCase().slice(0, 40)}-${todayStamp(now)}`;
  if (format === "xlsx") {
    return new Response(await tablesToXlsx([sheet]), {
      headers: attachmentHeaders(
        `${name}.xlsx`,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ),
    });
  }
  return new Response(tableToCsv(sheet), {
    headers: attachmentHeaders(`${name}.csv`, "text/csv; charset=utf-8"),
  });
}
