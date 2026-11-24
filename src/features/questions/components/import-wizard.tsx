"use client";

import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  FileSpreadsheetIcon,
  Loader2Icon,
  XCircleIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/forms/form-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { QUESTION_TYPE_LABEL, type QuestionType } from "@/lib/questions/constants";
import type { ImportAnalysis } from "../import-service";

type Bank = { id: string; name: string; subject: { code: string } };
type Phase = "idle" | "validating" | "validated" | "importing";

async function postImport(file: File, bankId: string, mode: "validate" | "commit") {
  const body = new FormData();
  body.set("file", file);
  body.set("bankId", bankId);
  body.set("mode", mode);
  const response = await fetch("/api/questions/import", { method: "POST", body });
  const json = (await response
    .json()
    .catch(() => ({ ok: false, error: "Unexpected server response." }))) as
    | { ok: false; error: string }
    | { ok: true; mode: "validate"; analysis: ImportAnalysis }
    | { ok: true; mode: "commit"; imported: number; skipped: number; newTopics: string[] };
  return json;
}

export function ImportWizard({ banks, defaultBankId }: { banks: Bank[]; defaultBankId?: string }) {
  const router = useRouter();
  const fileInputId = useId();
  const [bankId, setBankId] = useState(defaultBankId ?? banks[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(true);

  const reset = () => {
    setAnalysis(null);
    setError(null);
    setPhase("idle");
  };

  const validate = async () => {
    if (!file || !bankId) return;
    setPhase("validating");
    setError(null);
    const result = await postImport(file, bankId, "validate");
    if (!result.ok) {
      setError(result.error);
      setPhase("idle");
      return;
    }
    if (result.mode === "validate") {
      setAnalysis(result.analysis);
      setOnlyProblems(result.analysis.invalidRows + result.analysis.warningRows > 0);
      setPhase("validated");
    }
  };

  const commit = async () => {
    if (!file || !analysis) return;
    setPhase("importing");
    const result = await postImport(file, bankId, "commit");
    if (!result.ok) {
      setError(result.error);
      setPhase("validated");
      return;
    }
    if (result.mode === "commit") {
      toast.success(
        `Imported ${result.imported} question${result.imported === 1 ? "" : "s"}` +
          (result.skipped
            ? `, skipped ${result.skipped} invalid row${result.skipped === 1 ? "" : "s"}`
            : "") +
          (result.newTopics.length ? `, created ${result.newTopics.length} topic(s)` : "") +
          ".",
      );
      router.push(`/teacher/questions?bank=${bankId}`);
      router.refresh();
    }
  };

  const rows = analysis
    ? onlyProblems
      ? analysis.rows.filter((r) => !r.ok || r.warnings.length > 0)
      : analysis.rows
    : [];
  const busy = phase === "validating" || phase === "importing";

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>1. Choose the bank and file</h2>
          </CardTitle>
          <CardDescription>
            CSV or Excel (.xlsx), up to 2 MB and 1,000 questions. Nothing is saved until you confirm
            in step 2.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="import-bank">Import into bank</FieldLabel>
              <NativeSelect
                id="import-bank"
                className="w-full"
                value={bankId}
                disabled={busy}
                onChange={(e) => {
                  setBankId(e.target.value);
                  reset();
                }}
              >
                {banks.map((b) => (
                  <NativeSelectOption key={b.id} value={b.id}>
                    {b.subject.code} · {b.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={fileInputId}>Spreadsheet</FieldLabel>
              <Input
                id={fileInputId}
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={busy}
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  reset();
                }}
              />
              <FieldDescription>
                Use the template:{" "}
                <a
                  className="underline underline-offset-4"
                  href="/api/questions/template?format=xlsx"
                  download
                >
                  Excel
                </a>{" "}
                or{" "}
                <a
                  className="underline underline-offset-4"
                  href="/api/questions/template?format=csv"
                  download
                >
                  CSV
                </a>
                .
              </FieldDescription>
            </Field>
          </div>
          {error ? <FormAlert variant="error">{error}</FormAlert> : null}
          <Button onClick={validate} disabled={!file || !bankId || busy} className="self-start">
            {phase === "validating" ? (
              <Loader2Icon className="animate-spin" aria-hidden />
            ) : (
              <FileSpreadsheetIcon aria-hidden />
            )}
            {phase === "validating" ? "Checking file…" : "Check file"}
          </Button>
        </CardContent>
      </Card>

      {analysis ? (
        <Card aria-live="polite">
          <CardHeader>
            <CardTitle>
              <h2>2. Review and import</h2>
            </CardTitle>
            <CardDescription>
              {analysis.invalidRows > 0
                ? "Rows with errors are skipped. Fix them in your spreadsheet and import them later, or import the valid rows now."
                : "Every row is valid."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="secondary">{analysis.totalRows} rows</Badge>
              <Badge className="bg-emerald-600 text-white">
                <CheckCircle2Icon aria-hidden /> {analysis.validRows} valid
              </Badge>
              {analysis.invalidRows > 0 ? (
                <Badge variant="destructive">
                  <XCircleIcon aria-hidden /> {analysis.invalidRows} with errors
                </Badge>
              ) : null}
              {analysis.warningRows > 0 ? (
                <Badge
                  variant="outline"
                  className="border-amber-500 text-amber-700 dark:text-amber-400"
                >
                  <AlertTriangleIcon aria-hidden /> {analysis.warningRows} possible duplicates
                </Badge>
              ) : null}
            </div>
            {analysis.newTopics.length > 0 ? (
              <p className="text-sm">
                New topics that will be created:{" "}
                {analysis.newTopics.map((t) => (
                  <Badge key={t} variant="outline" className="mr-1">
                    {t}
                  </Badge>
                ))}
              </p>
            ) : null}
            {analysis.ignoredColumns.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                Ignored unknown columns: {analysis.ignoredColumns.join(", ")}
              </p>
            ) : null}

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={onlyProblems}
                onChange={(e) => setOnlyProblems(e.target.checked)}
              />
              Show only rows with errors or warnings
            </label>

            {rows.length > 0 ? (
              <div className="max-h-[28rem] overflow-auto rounded-lg border">
                <Table>
                  <TableHeader className="sticky top-0 bg-card">
                    <TableRow>
                      <TableHead className="w-16">Row</TableHead>
                      <TableHead className="w-12">
                        <span className="sr-only">Status</span>
                      </TableHead>
                      <TableHead className="w-[45%] min-w-48">Question</TableHead>
                      <TableHead className="min-w-56">Problems</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.rowNumber}>
                        <TableCell className="tabular-nums">{r.rowNumber}</TableCell>
                        <TableCell>
                          {!r.ok ? (
                            <XCircleIcon
                              className="size-4 text-destructive"
                              aria-label="Has errors"
                            />
                          ) : r.warnings.length ? (
                            <AlertTriangleIcon
                              className="size-4 text-amber-600"
                              aria-label="Has warnings"
                            />
                          ) : (
                            <CheckCircle2Icon
                              className="size-4 text-emerald-600"
                              aria-label="Valid"
                            />
                          )}
                        </TableCell>
                        <TableCell className="max-w-0 whitespace-normal">
                          <span className="line-clamp-2">
                            {r.stem || <em className="text-muted-foreground">(empty)</em>}
                          </span>
                          {r.type ? (
                            <span className="text-xs text-muted-foreground">
                              {QUESTION_TYPE_LABEL[r.type as QuestionType] ?? r.type}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <ul className="flex flex-col gap-0.5 text-sm">
                            {r.errors.map((e, i) => (
                              <li key={`e${i}`} className="text-destructive">
                                {e.column !== "row" ? (
                                  <code className="mr-1 text-xs">{e.column}</code>
                                ) : null}
                                {e.message}
                              </li>
                            ))}
                            {r.warnings.map((w, i) => (
                              <li key={`w${i}`} className="text-amber-700 dark:text-amber-400">
                                {w}
                              </li>
                            ))}
                          </ul>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No problems found.</p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={commit} disabled={analysis.validRows === 0 || busy}>
                {phase === "importing" ? (
                  <Loader2Icon className="animate-spin" aria-hidden />
                ) : null}
                {phase === "importing"
                  ? "Importing…"
                  : `Import ${analysis.validRows} valid question${analysis.validRows === 1 ? "" : "s"}`}
              </Button>
              <Button variant="ghost" onClick={reset} disabled={busy}>
                Start over
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
