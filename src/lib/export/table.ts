import ExcelJS from "exceljs";
import Papa from "papaparse";
import { neutralizeFormula } from "@/lib/questions/spreadsheet/csv-safety";

/** One column of an exported table. `width` is in Excel character units. */
export type ExportColumn<K extends string = string> = { key: K; header: string; width?: number };
export type ExportCell = string | number | boolean | null | undefined;
export type ExportRow<K extends string = string> = Partial<Record<K, ExportCell>>;

export type ExportSheet<K extends string = string> = {
  name: string;
  columns: readonly ExportColumn<K>[];
  rows: readonly ExportRow<K>[];
};

function cellText(value: ExportCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value);
}

/**
 * UTF-8 CSV with BOM (so Excel shows accents correctly) and CRLF line endings. Text that could
 * be read as a formula is neutralised (OWASP CSV injection); numbers are written as they are.
 */
export function tableToCsv<K extends string>(sheet: ExportSheet<K>): string {
  const data = sheet.rows.map((row) =>
    sheet.columns.map((column) => {
      const value = row[column.key];
      return typeof value === "number" ? String(value) : neutralizeFormula(cellText(value));
    }),
  );
  return `﻿${Papa.unparse(
    { fields: sheet.columns.map((c) => c.header), data },
    { newline: "\r\n" },
  )}`;
}

/**
 * XLSX workbook. Cells are written as typed values (numbers as numbers, everything else as
 * text), never as formulas, so formula injection is impossible here.
 */
export async function tablesToXlsx(
  sheets: readonly ExportSheet[],
): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ExamFlow";
  for (const sheet of sheets) {
    const ws = workbook.addWorksheet(sheet.name.slice(0, 31), {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    ws.columns = sheet.columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 14 }));
    ws.getRow(1).font = { bold: true };
    for (const row of sheet.rows) {
      ws.addRow(
        Object.fromEntries(
          sheet.columns.map((c) => {
            const value = row[c.key];
            return [c.key, typeof value === "number" ? value : cellText(value)];
          }),
        ),
      );
    }
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
