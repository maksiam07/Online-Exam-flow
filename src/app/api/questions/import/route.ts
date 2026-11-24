import { analyzeImport, commitImport } from "@/features/questions/import-service";
import { canManageBank } from "@/lib/questions/access";
import { IMPORT_LIMITS, detectKind } from "@/lib/questions/spreadsheet/read";
import { authorizeRequest } from "@/lib/rbac/guards";
import { audit } from "@/lib/server/audit";
import { clientIpFrom, userAgentFrom } from "@/lib/server/client-ip";
import { db } from "@/lib/server/db";
import { authErrorStatus, jsonError } from "@/lib/server/http";
import { rateLimit, rateLimitKey } from "@/lib/server/rate-limit";
import { isSameOriginRequest } from "@/lib/server/same-origin";

const IMPORT_RATE = { limit: 60, windowSeconds: 60 * 60 };

/**
 * POST multipart/form-data { file, bankId, mode: "validate" | "commit" }.
 * "validate" reports per-row problems without writing; "commit" re-validates the same file and
 * inserts the valid rows. The file is never stored — it is parsed in memory and discarded.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) return jsonError(403, "Cross-site request blocked.");

  const authz = await authorizeRequest({ permission: "question:write" });
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);
  const { user } = authz;

  const limit = await rateLimit(rateLimitKey("import:user", user.id), IMPORT_RATE);
  if (!limit.ok) return jsonError(429, "Too many imports. Please wait a while and try again.");

  const declaredSize = Number(request.headers.get("content-length") ?? 0);
  if (declaredSize > IMPORT_LIMITS.maxBytes + 64 * 1024) {
    return jsonError(413, "The file is larger than 2 MB. Split it into smaller files.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Expected a file upload.");
  }
  const file = form.get("file");
  const bankId = form.get("bankId");
  const mode = form.get("mode") === "commit" ? "commit" : "validate";
  if (!(file instanceof File)) return jsonError(400, "Choose a CSV or Excel file.");
  if (typeof bankId !== "string" || !bankId) return jsonError(400, "Choose a question bank.");
  if (file.size === 0) return jsonError(400, "The file is empty.");
  if (file.size > IMPORT_LIMITS.maxBytes)
    return jsonError(413, "The file is larger than 2 MB. Split it into smaller files.");

  const bank = await db.questionBank.findUnique({
    where: { id: bankId },
    select: { id: true, name: true, ownerId: true, subjectId: true },
  });
  if (!bank || !canManageBank(user, bank))
    return jsonError(404, "Choose one of your own question banks.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectKind(file.name, bytes);
  if (!kind)
    return jsonError(
      415,
      "Unsupported file. Upload a .csv or .xlsx file (older .xls files are not supported).",
    );

  const result = await analyzeImport(bank, kind, bytes);
  if (!result.ok) return jsonError(422, result.error);
  const { analysis, prepared } = result;

  if (mode === "validate") {
    return Response.json(
      { ok: true, mode, bank: { id: bank.id, name: bank.name }, analysis },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (prepared.length === 0) return jsonError(422, "There are no valid questions to import.");
  const { imported } = await commitImport(bank, user.id, prepared, analysis.newTopics);
  await audit({
    actorId: user.id,
    action: "question.import",
    entityType: "QuestionBank",
    entityId: bank.id,
    metadata: {
      file: file.name.slice(0, 200),
      imported,
      skippedInvalid: analysis.invalidRows,
      newTopics: analysis.newTopics.length,
    },
    ip: clientIpFrom(request.headers),
    userAgent: userAgentFrom(request.headers),
  });
  return Response.json(
    { ok: true, mode, imported, skipped: analysis.invalidRows, newTopics: analysis.newTopics },
    { headers: { "Cache-Control": "no-store" } },
  );
}
