import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { stemKey } from "@/lib/domain/text";
import { toQuestionRecord } from "@/lib/questions/persist";
import { readSpreadsheet, type SpreadsheetKind } from "@/lib/questions/spreadsheet/read";
import {
  parseSheetRow,
  type CellIssue,
  type ImportedQuestion,
} from "@/lib/questions/spreadsheet/rows";
import { db } from "@/lib/server/db";

export type ImportRowReport = {
  rowNumber: number;
  ok: boolean;
  type: string | null;
  stem: string;
  errors: CellIssue[];
  warnings: string[];
};

export type ImportAnalysis = {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  warningRows: number;
  newTopics: string[];
  ignoredColumns: string[];
  rows: ImportRowReport[];
};

type Prepared = { rowNumber: number; question: ImportedQuestion; topicNames: string[] };

type Bank = { id: string; subjectId: string };

const preview = (text: string) => (text.length > 140 ? `${text.slice(0, 140)}…` : text);

/**
 * Parses and validates every row without writing anything. The same function runs again on
 * commit, so what gets imported is exactly what the teacher was shown (nothing is cached
 * between the two requests — serverless-safe).
 */
export async function analyzeImport(
  bank: Bank,
  kind: SpreadsheetKind,
  bytes: Uint8Array,
): Promise<
  { ok: false; error: string } | { ok: true; analysis: ImportAnalysis; prepared: Prepared[] }
> {
  const read = await readSpreadsheet(kind, bytes);
  if (!read.ok) return read;

  const [topics, existing] = await Promise.all([
    db.topic.findMany({ where: { subjectId: bank.subjectId }, select: { name: true } }),
    db.question.findMany({ where: { bankId: bank.id }, select: { stem: true } }),
  ]);
  const knownTopics = new Set(topics.map((t) => t.name.toLowerCase()));
  const existingStems = new Set(existing.map((q) => stemKey(q.stem)));
  const seenInFile = new Map<string, number>();
  const newTopics = new Map<string, string>();

  const prepared: Prepared[] = [];
  const reports: ImportRowReport[] = read.rows.map(({ rowNumber, row }) => {
    const parsed = parseSheetRow(row);
    const stem = (row.stem ?? "").trim();
    if (!parsed.ok) {
      return {
        rowNumber,
        ok: false,
        type: row.type?.trim() || null,
        stem: preview(stem),
        errors: parsed.errors,
        warnings: [],
      };
    }
    const warnings: string[] = [];
    const key = stemKey(parsed.question.stem);
    if (existingStems.has(key))
      warnings.push("A question with the same text already exists in this bank.");
    const firstRow = seenInFile.get(key);
    if (firstRow) warnings.push(`Same question text as row ${firstRow}.`);
    else seenInFile.set(key, rowNumber);
    for (const name of parsed.topicNames) {
      const lower = name.toLowerCase();
      if (!knownTopics.has(lower) && !newTopics.has(lower)) newTopics.set(lower, name);
    }
    prepared.push({ rowNumber, question: parsed.question, topicNames: parsed.topicNames });
    return {
      rowNumber,
      ok: true,
      type: parsed.question.type,
      stem: preview(parsed.question.stem),
      errors: [],
      warnings,
    };
  });

  return {
    ok: true,
    prepared,
    analysis: {
      totalRows: reports.length,
      validRows: prepared.length,
      invalidRows: reports.length - prepared.length,
      warningRows: reports.filter((r) => r.warnings.length > 0).length,
      newTopics: [...newTopics.values()],
      ignoredColumns: read.ignoredColumns,
      rows: reports,
    },
  };
}

/**
 * Writes all valid rows in one transaction using a fixed number of bulk statements
 * (independent of row count), so even 1,000 questions import in a few round trips.
 */
export async function commitImport(
  bank: Bank,
  authorId: string,
  prepared: Prepared[],
  newTopics: string[],
): Promise<{ imported: number }> {
  return db.$transaction(
    async (tx) => {
      if (newTopics.length > 0) {
        await tx.topic.createMany({
          data: newTopics.map((name) => ({ subjectId: bank.subjectId, name })),
          skipDuplicates: true,
        });
      }
      const topics = await tx.topic.findMany({
        where: { subjectId: bank.subjectId },
        select: { id: true, name: true },
      });
      const topicIdByName = new Map(topics.map((t) => [t.name.toLowerCase(), t.id]));

      const questions: Prisma.QuestionCreateManyInput[] = [];
      const options: Prisma.OptionCreateManyInput[] = [];
      const links: Prisma.QuestionTopicCreateManyInput[] = [];

      for (const item of prepared) {
        const id = randomUUID();
        const { record, options: opts } = toQuestionRecord({
          ...item.question,
          bankId: bank.id,
          topicIds: [],
        });
        questions.push({ id, bankId: bank.id, authorId, ...record });
        opts.forEach((o) =>
          options.push({
            id: randomUUID(),
            questionId: id,
            text: o.text,
            isCorrect: o.isCorrect,
            position: o.position,
          }),
        );
        for (const name of item.topicNames) {
          const topicId = topicIdByName.get(name.toLowerCase());
          if (topicId) links.push({ questionId: id, topicId });
        }
      }

      await tx.question.createMany({ data: questions });
      if (options.length > 0) await tx.option.createMany({ data: options });
      if (links.length > 0)
        await tx.questionTopic.createMany({ data: links, skipDuplicates: true });
      return { imported: questions.length };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}
