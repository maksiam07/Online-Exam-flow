import { getExamAnalytics } from "@/features/analytics/queries";
import { DIFFICULTY_BAND_LABEL, DISCRIMINATION_BAND_LABEL } from "@/lib/analytics/labels";
import { tablesToXlsx, tableToCsv, type ExportSheet } from "@/lib/export/table";
import { QUESTION_TYPE_LABEL } from "@/lib/questions/constants";
import { authorizeRequest } from "@/lib/rbac/guards";
import { limitDownloads } from "@/lib/server/rate-limit";
import { audit } from "@/lib/server/audit";
import { clientIpFrom, userAgentFrom } from "@/lib/server/client-ip";
import { attachmentHeaders, authErrorStatus, jsonError, todayStamp } from "@/lib/server/http";

/**
 * GET ?format=csv|xlsx — question statistics. The CSV holds the per-question table; the Excel
 * workbook adds the summary, score distribution and answer-choice counts as extra sheets.
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/exams/[examId]/analytics/export">,
): Promise<Response> {
  const authz = await authorizeRequest({ permission: "result:export" });
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);
  const limited = await limitDownloads(authz.user.id);
  if (limited) return limited;
  const { examId } = await ctx.params;
  const now = new Date();
  const data = await getExamAnalytics(authz.user, examId, now);
  if (!data) return jsonError(404, "Exam not found.");
  const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  const questions: ExportSheet = {
    name: "Questions",
    columns: [
      { key: "label", header: "Question", width: 9 },
      { key: "source", header: "Source", width: 14 },
      { key: "type", header: "Type", width: 16 },
      { key: "stem", header: "Text", width: 60 },
      { key: "topics", header: "Topics", width: 24 },
      { key: "marks", header: "Marks", width: 8 },
      { key: "received", header: "Students", width: 9 },
      { key: "answered", header: "Answered", width: 9 },
      { key: "pending", header: "Awaiting grading", width: 10 },
      { key: "p", header: "Difficulty p", width: 11 },
      { key: "pBand", header: "Difficulty", width: 11 },
      { key: "d", header: "Discrimination D", width: 13 },
      { key: "dBand", header: "Discrimination", width: 24 },
      { key: "skip", header: "Skipped %", width: 10 },
      { key: "meanTime", header: "Mean time (s)", width: 11 },
      { key: "medianTime", header: "Median time (s)", width: 11 },
    ],
    rows: data.items.map((i) => ({
      label: i.label,
      source: i.source.kind === "RULE" ? `Random rule ${i.source.rule}` : "Fixed",
      type: QUESTION_TYPE_LABEL[i.type],
      stem: i.stem,
      topics: i.topics.join(", "),
      marks: Number(i.marks),
      received: i.stats.received,
      answered: i.stats.answered,
      pending: i.stats.pending,
      p: i.stats.difficulty,
      pBand: i.stats.difficultyBand ? DIFFICULTY_BAND_LABEL[i.stats.difficultyBand] : "",
      d: i.stats.discrimination,
      dBand: i.stats.discriminationBand
        ? DISCRIMINATION_BAND_LABEL[i.stats.discriminationBand]
        : i.stats.graded > 0
          ? `insufficient data (< ${data.minStudents})`
          : "",
      skip: Math.round(i.stats.skipRate * 1000) / 10,
      meanTime: i.stats.meanTimeMs === null ? null : Math.round(i.stats.meanTimeMs / 1000),
      medianTime: i.stats.medianTimeMs === null ? null : Math.round(i.stats.medianTimeMs / 1000),
    })),
  };

  await audit({
    actorId: authz.user.id,
    action: "analytics.export",
    entityType: "Exam",
    entityId: data.exam.id,
    metadata: { format },
    ip: clientIpFrom(request.headers),
    userAgent: userAgentFrom(request.headers),
  });

  const name = `analytics-${data.exam.title.toLowerCase().slice(0, 40)}-${todayStamp(now)}`;
  if (format === "csv") {
    return new Response(tableToCsv(questions), {
      headers: attachmentHeaders(`${name}.csv`, "text/csv; charset=utf-8"),
    });
  }

  const summary: ExportSheet = {
    name: "Summary",
    columns: [
      { key: "metric", header: "Metric", width: 28 },
      { key: "value", header: "Value", width: 40 },
    ],
    rows: [
      { metric: "Exam", value: data.exam.title },
      { metric: "Subject", value: `${data.exam.subject.code} — ${data.exam.subject.name}` },
      { metric: "Teacher", value: data.exam.teacher },
      { metric: "Students assigned", value: data.participation.assigned },
      { metric: "Students finished", value: data.participation.finished },
      { metric: "Attempts", value: data.participation.attempts },
      { metric: "Mean %", value: data.stats?.mean ?? null },
      { metric: "Median %", value: data.stats?.median ?? null },
      { metric: "Standard deviation", value: data.stats?.stdDev ?? null },
      { metric: "Lowest %", value: data.stats?.min ?? null },
      { metric: "Highest %", value: data.stats?.max ?? null },
      { metric: "Pass rate %", value: data.passRate },
      { metric: "Provisional results", value: data.provisional },
      {
        metric: "Median minutes taken",
        value:
          data.medianDurationMs === null ? null : Math.round(data.medianDurationMs / 6000) / 10,
      },
      { metric: "Basis", value: "Best attempt per student" },
    ],
  };
  const distribution: ExportSheet = {
    name: "Distribution",
    columns: [
      { key: "band", header: "Score band %", width: 14 },
      { key: "count", header: "Students", width: 10 },
    ],
    rows: data.distribution.map((b) => ({ band: b.label, count: b.count })),
  };
  const options: ExportSheet = {
    name: "Answer choices",
    columns: [
      { key: "label", header: "Question", width: 9 },
      { key: "option", header: "Option", width: 50 },
      { key: "correct", header: "Correct", width: 8 },
      { key: "count", header: "Picked by", width: 10 },
      { key: "share", header: "Share of answers %", width: 12 },
    ],
    rows: data.items.flatMap((i) =>
      (i.options ?? []).map((o) => ({
        label: i.label,
        option: o.text,
        correct: o.correct,
        count: o.count,
        share: Math.round(o.share * 1000) / 10,
      })),
    ),
  };

  return new Response(await tablesToXlsx([summary, questions, distribution, options]), {
    headers: attachmentHeaders(
      `${name}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
  });
}
