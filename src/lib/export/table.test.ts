import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { tablesToXlsx, tableToCsv, type ExportSheet } from "./table";

const sheet: ExportSheet<"name" | "score" | "passed" | "note"> = {
  name: "Results",
  columns: [
    { key: "name", header: "Student" },
    { key: "score", header: "Score" },
    { key: "passed", header: "Passed" },
    { key: "note", header: "Note" },
  ],
  rows: [
    { name: "Ana, B.", score: 12.5, passed: true, note: '=HYPERLINK("x")' },
    { name: "Omar", score: -1, passed: false, note: null },
  ],
};

describe("tableToCsv", () => {
  it("writes a BOM, headers, quoted text, CRLF and neutralised formulas", () => {
    const csv = tableToCsv(sheet);
    expect(csv.startsWith("﻿Student,Score,Passed,Note\r\n")).toBe(true);
    expect(csv).toContain('"Ana, B.",12.5,yes,"\'=HYPERLINK(""x"")"');
    expect(csv).toContain("Omar,-1,no,");
  });
});

describe("tablesToXlsx", () => {
  it("writes numbers as numbers and formulas as plain text", async () => {
    const bytes = await tablesToXlsx([sheet]);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes.buffer);
    const ws = workbook.getWorksheet("Results")!;
    expect(ws.getRow(1).getCell(1).value).toBe("Student");
    expect(ws.getRow(2).getCell(2).value).toBe(12.5);
    expect(ws.getRow(2).getCell(4).value).toBe('=HYPERLINK("x")');
    expect(ws.getRow(2).getCell(4).type).toBe(ExcelJS.ValueType.String);
  });
});
