import { describe, expect, it } from "vitest";
import { decodeText, detectKind, matrixToRows, readSpreadsheet, IMPORT_LIMITS } from "./read";
import { parseSheetRow } from "./rows";
import { TEMPLATE_ROWS } from "./template";
import { rowsToCsv, rowsToXlsx } from "./write";

const utf8 = (text: string) => new TextEncoder().encode(text);

describe("detectKind", () => {
  it("accepts CSV text and real XLSX (zip) files", () => {
    expect(detectKind("q.csv", utf8("type,stem\n"))).toBe("csv");
    expect(detectKind("Q.XLSX", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1]))).toBe("xlsx");
  });
  it("rejects mismatched content and other extensions", () => {
    expect(detectKind("q.xlsx", utf8("type,stem"))).toBeNull();
    expect(detectKind("q.csv", new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBeNull();
    expect(detectKind("q.csv", new Uint8Array([0x74, 0x00, 0x79]))).toBeNull();
    expect(detectKind("q.xls", new Uint8Array([0xd0, 0xcf]))).toBeNull();
    expect(detectKind("q.exe", utf8("MZ"))).toBeNull();
  });
});

describe("decodeText", () => {
  it("strips the UTF-8 BOM", () => {
    expect(decodeText(utf8("﻿type"))).toBe("type");
  });
  it("falls back to Windows-1252 for Excel's ANSI CSV export", () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe("café");
  });
});

describe("matrixToRows", () => {
  it("maps headers, skips blank lines and keeps spreadsheet row numbers", () => {
    const result = matrixToRows([
      ["", ""],
      ["Type", "Question", "Notes"],
      ["essay", "Discuss A"],
      ["", ""],
      ["essay", "Discuss B"],
    ]);
    expect(result).toEqual({
      ok: true,
      ignoredColumns: ["Notes"],
      rows: [
        { rowNumber: 3, row: { type: "essay", stem: "Discuss A" } },
        { rowNumber: 5, row: { type: "essay", stem: "Discuss B" } },
      ],
    });
  });

  it.each([
    [[], "The file is empty."],
    [[["type"]], "Missing required column: stem"],
    [[["type", "stem", "Question"]], 'Column "Question" appears more than once.'],
    [[["type", "stem"]], "The file has a header row but no questions."],
  ])("rejects %j", (matrix, message) => {
    const result = matrixToRows(matrix as string[][]);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain(message);
  });

  it("enforces the row limit", () => {
    const rows = Array.from({ length: IMPORT_LIMITS.maxRows + 1 }, () => ["essay", "Discuss"]);
    const result = matrixToRows([["type", "stem"], ...rows]);
    expect(!result.ok && result.error).toMatch(/limit is 1000/);
  });
});

describe("readSpreadsheet (CSV)", () => {
  it("handles semicolon delimiters, CRLF and quoted multi-line cells", async () => {
    const csv = 'type;stem;explanation\r\nessay;"Line one\nline two";"Uses ""quotes"""\r\n';
    const result = await readSpreadsheet("csv", utf8(csv));
    expect(result).toEqual({
      ok: true,
      ignoredColumns: [],
      rows: [
        {
          rowNumber: 2,
          row: { type: "essay", stem: "Line one\nline two", explanation: 'Uses "quotes"' },
        },
      ],
    });
  });
});

describe("template and round trips through real files", () => {
  it("every template row is a valid question", () => {
    for (const row of TEMPLATE_ROWS) expect(parseSheetRow(row).ok).toBe(true);
  });

  it("CSV export can be re-imported unchanged (including formula-like text)", async () => {
    const rows = [
      ...TEMPLATE_ROWS,
      { type: "essay", stem: "=cmd|' /C calc'!A0 is a classic attack", marks: "1" },
    ];
    const csv = rowsToCsv(rows);
    expect(csv).toContain("'=cmd");
    const result = await readSpreadsheet("csv", utf8(csv));
    if (!result.ok) throw new Error(result.error);
    const reparsed = result.rows.map(({ row }) => parseSheetRow(row));
    expect(reparsed.every((r) => r.ok)).toBe(true);
    const last = reparsed.at(-1);
    expect(last?.ok && last.question.stem).toBe("=cmd|' /C calc'!A0 is a classic attack");
  });

  it("XLSX export can be re-imported", async () => {
    const bytes = await rowsToXlsx(TEMPLATE_ROWS);
    expect(detectKind("questions.xlsx", bytes)).toBe("xlsx");
    const result = await readSpreadsheet("xlsx", bytes);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows).toHaveLength(TEMPLATE_ROWS.length);
    expect(result.rows.map(({ row }) => parseSheetRow(row).ok)).toEqual(
      TEMPLATE_ROWS.map(() => true),
    );
    expect(result.rows[0]?.row.stem).toBe(TEMPLATE_ROWS[0]?.stem);
  });

  it("reports unreadable XLSX content gracefully", async () => {
    const result = await readSpreadsheet("xlsx", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0]));
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/could not be read/) });
  });
});
