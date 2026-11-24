import { TEMPLATE_ROWS } from "@/lib/questions/spreadsheet/template";
import { rowsToCsv, rowsToXlsx } from "@/lib/questions/spreadsheet/write";
import { authorizeRequest } from "@/lib/rbac/guards";
import { attachmentHeaders, authErrorStatus, jsonError } from "@/lib/server/http";

/** GET ?format=csv|xlsx — the import template with one example row per question type. */
export async function GET(request: Request): Promise<Response> {
  const authz = await authorizeRequest({ permission: "question:write" });
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);

  const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  if (format === "xlsx") {
    return new Response(await rowsToXlsx(TEMPLATE_ROWS), {
      headers: attachmentHeaders(
        "question-import-template.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ),
    });
  }
  return new Response(rowsToCsv(TEMPLATE_ROWS), {
    headers: attachmentHeaders("question-import-template.csv", "text/csv; charset=utf-8"),
  });
}
