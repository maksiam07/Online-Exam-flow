import ExcelJS from "exceljs";
import Papa from "papaparse";
import { COLUMNS, REQUIRED_COLUMNS, normalizeHeader, type Column, type SheetRow } from "./columns";

export const IMPORT_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  maxRows: 1000,
  maxColumns: 60,
} as const;

export type SpreadsheetKind = "csv" | "xlsx";

/**
 * Decides the format from the extension *and* the content, so a renamed file cannot smuggle
 * a different format past the parser. XLSX files are ZIP archives ("PK\x03\x04").
 */
export function detectKind(fileName: string, bytes: Uint8Array): SpreadsheetKind | null {
  const ext = fileName.toLowerCase().split(".").pop();
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (ext === "xlsx") return isZip ? "xlsx" : null;
  if (ext === "csv" || ext === "txt") {
    if (isZip) return null;
    // Text files never contain NUL bytes; binaries almost always do.
    return bytes.subarray(0, 4096).includes(0) ? null : "csv";
  }
  return null;
}

/** UTF-8 first; Excel on Windows saves "CSV" as Windows-1252, so fall back to that. */
export function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return text.replace(/^﻿/, "");
}

function readCsv(bytes: Uint8Array): string[][] {
  const result = Papa.parse<string[]>(decodeText(bytes), { skipEmptyLines: false });
  return result.data.map((row) => row.map((cell) => String(cell ?? "")));
}

/** Converts any ExcelJS cell value to text. Formulas are never evaluated — only cached results are read. */
export function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText))
      return value.richText.map((r) => r.text).join("");
    if ("result" in value) return cellToString((value.result ?? null) as ExcelJS.CellValue);
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("error" in value) return "";
  }
  return "";
}

async function readXlsx(bytes: Uint8Array): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  // ExcelJS's typings expect a Node Buffer; at runtime it accepts any ArrayBuffer view.
  await workbook.xlsx.load(Buffer.from(bytes) as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const matrix: string[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const values = Array.isArray(row.values) ? row.values : [];
    // row.values is 1-based and sparse.
    matrix[rowNumber - 1] = Array.from({ length: Math.max(0, values.length - 1) }, (_, i) =>
      cellToString(values[i + 1] as ExcelJS.CellValue),
    );
  });
  return Array.from({ length: matrix.length }, (_, i) => matrix[i] ?? []);
}

export type ReadResult =
  | { ok: true; rows: Array<{ rowNumber: number; row: SheetRow }>; ignoredColumns: string[] }
  | { ok: false; error: string };

/** Turns a raw cell matrix into header-keyed rows with their original spreadsheet row numbers. */
export function matrixToRows(matrix: string[][]): ReadResult {
  const headerIndex = matrix.findIndex((row) => row.some((cell) => cell.trim() !== ""));
  if (headerIndex === -1) return { ok: false, error: "The file is empty." };
  const header = matrix[headerIndex] ?? [];
  if (header.length > IMPORT_LIMITS.maxColumns) {
    return {
      ok: false,
      error: `Too many columns (${header.length}). The template has ${COLUMNS.length}.`,
    };
  }

  const columnAt: Array<Column | null> = [];
  const ignoredColumns: string[] = [];
  const seen = new Set<Column>();
  for (const raw of header) {
    const column = normalizeHeader(raw);
    if (column && seen.has(column)) {
      return { ok: false, error: `Column "${raw.trim()}" appears more than once.` };
    }
    if (column) seen.add(column);
    else if (raw.trim()) ignoredColumns.push(raw.trim());
    columnAt.push(column);
  }
  const missing = REQUIRED_COLUMNS.filter((c) => !seen.has(c));
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Missing required column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. Download the template to see the expected headers.`,
    };
  }

  const rows: Array<{ rowNumber: number; row: SheetRow }> = [];
  for (let i = headerIndex + 1; i < matrix.length; i++) {
    const cells = matrix[i] ?? [];
    if (!cells.some((cell) => cell.trim() !== "")) continue;
    const row: SheetRow = {};
    cells.forEach((cell, c) => {
      const column = columnAt[c];
      if (column) row[column] = cell;
    });
    rows.push({ rowNumber: i + 1, row });
    if (rows.length > IMPORT_LIMITS.maxRows) {
      return {
        ok: false,
        error: `Too many questions: the limit is ${IMPORT_LIMITS.maxRows} per file. Split it into smaller files.`,
      };
    }
  }
  if (rows.length === 0) return { ok: false, error: "The file has a header row but no questions." };
  return { ok: true, rows, ignoredColumns };
}

export async function readSpreadsheet(
  kind: SpreadsheetKind,
  bytes: Uint8Array,
): Promise<ReadResult> {
  try {
    const matrix = kind === "csv" ? readCsv(bytes) : await readXlsx(bytes);
    return matrixToRows(matrix);
  } catch {
    return {
      ok: false,
      error:
        kind === "xlsx"
          ? "This Excel file could not be read. Save it again as .xlsx and retry."
          : "This CSV file could not be read.",
    };
  }
}
