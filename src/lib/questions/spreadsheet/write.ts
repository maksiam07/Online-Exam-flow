import ExcelJS from "exceljs";
import Papa from "papaparse";
import { COLUMNS, COLUMN_HELP, type SheetRow } from "./columns";
import { neutralizeFormula } from "./csv-safety";

/** UTF-8 with BOM (so Excel shows accents correctly) and CRLF line endings. */
export function rowsToCsv(rows: readonly SheetRow[]): string {
  const data = rows.map((row) => COLUMNS.map((column) => neutralizeFormula(row[column] ?? "")));
  return `﻿${Papa.unparse({ fields: [...COLUMNS], data }, { newline: "\r\n" })}`;
}

const COLUMN_WIDTH: Partial<Record<(typeof COLUMNS)[number], number>> = {
  type: 12,
  stem: 60,
  correct: 10,
  accepted_answers: 30,
  topics: 28,
  explanation: 40,
};

/**
 * XLSX cells are written as typed text values (never as formulas), so formula injection is not
 * possible here and no apostrophe prefix is needed.
 */
export async function rowsToXlsx(rows: readonly SheetRow[]): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ExamFlow";
  const sheet = workbook.addWorksheet("Questions", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = COLUMNS.map((column) => ({
    header: column,
    key: column,
    width: COLUMN_WIDTH[column] ?? (column.startsWith("option_") ? 22 : 14),
  }));
  sheet.getRow(1).font = { bold: true };
  for (const row of rows) {
    sheet.addRow(Object.fromEntries(COLUMNS.map((column) => [column, row[column] ?? ""])));
  }
  sheet.getColumn("stem").alignment = { wrapText: true, vertical: "top" };

  const help = workbook.addWorksheet("How to fill in");
  help.columns = [
    { header: "Column", key: "column", width: 22 },
    { header: "What to put there", key: "help", width: 100 },
  ];
  help.getRow(1).font = { bold: true };
  for (const [column, text] of Object.entries(COLUMN_HELP)) help.addRow({ column, help: text });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
