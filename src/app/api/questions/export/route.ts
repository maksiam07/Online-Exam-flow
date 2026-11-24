import { parseQuestionFilters, questionWhere } from "@/lib/questions/filters";
import { questionToSheetRow } from "@/lib/questions/spreadsheet/rows";
import { rowsToCsv, rowsToXlsx } from "@/lib/questions/spreadsheet/write";
import { authorizeRequest } from "@/lib/rbac/guards";
import { limitDownloads } from "@/lib/server/rate-limit";
import { audit } from "@/lib/server/audit";
import { clientIpFrom, userAgentFrom } from "@/lib/server/client-ip";
import { db } from "@/lib/server/db";
import { attachmentHeaders, authErrorStatus, jsonError, todayStamp } from "@/lib/server/http";

const MAX_EXPORT = 5000;

/** GET ?format=csv|xlsx plus the same filters as the questions list. Answer keys included (teachers only). */
export async function GET(request: Request): Promise<Response> {
  const authz = await authorizeRequest({ permission: "question:read" });
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);
  const { user } = authz;
  const limited = await limitDownloads(user.id);
  if (limited) return limited;

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const filters = parseQuestionFilters(Object.fromEntries(url.searchParams));

  const questions = await db.question.findMany({
    where: questionWhere(user, filters),
    orderBy: [{ bank: { name: "asc" } }, { createdAt: "asc" }],
    take: MAX_EXPORT,
    select: {
      type: true,
      stem: true,
      explanation: true,
      difficulty: true,
      defaultMarks: true,
      scoringMode: true,
      acceptedAnswers: true,
      caseSensitive: true,
      numericAnswer: true,
      tolerance: true,
      options: { select: { id: true, text: true, isCorrect: true, position: true } },
      topics: { select: { topic: { select: { name: true } } } },
    },
  });
  const rows = questions.map((q) =>
    questionToSheetRow({ ...q, topics: q.topics.map((t) => t.topic.name) }),
  );

  await audit({
    actorId: user.id,
    action: "question.export",
    entityType: "Question",
    metadata: { format, count: rows.length, filters: JSON.parse(JSON.stringify(filters)) },
    ip: clientIpFrom(request.headers),
    userAgent: userAgentFrom(request.headers),
  });

  const name = `questions-${todayStamp()}`;
  if (format === "xlsx") {
    const bytes = await rowsToXlsx(rows);
    return new Response(bytes, {
      headers: attachmentHeaders(
        `${name}.xlsx`,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ),
    });
  }
  return new Response(rowsToCsv(rows), {
    headers: attachmentHeaders(`${name}.csv`, "text/csv; charset=utf-8"),
  });
}
