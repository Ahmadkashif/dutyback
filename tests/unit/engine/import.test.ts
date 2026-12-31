import { describe, expect, it } from "vitest";
import { capeFiles } from "@/engine/cape";
import { importRows, matchColumns, mergeEntry } from "@/engine/import";
import { readRules } from "@/engine/rules";
import { readText, readXlsx, writeXlsx } from "@/engine/table";
import { entry, row } from "./build";

const asOf = "2026-12-31";
const report = `Entry Summary Line Tariff Details,,,,,,,,
Run date: 12/31/2026,,,,,,,,
Entry Summary Number,Entry Date,Importer Number,Entry Type Code,Line Number,HTS Number - Full,Line Tariff Duty Amount,Line Tariff Goods Value Amount,Liquidation Status,Liquidation/Closure Date
8SP-0123456-7,06/02/2025,12-3456789,01,1,9903.01.24,"$2,000.00","10,000.00",Liquidated,12/01/2026
8SP-0123456-7,06/02/2025,12-3456789,01,1,9903.01.25,"$1,000.00","10,000.00",Liquidated,12/01/2026
8SP-0123456-7,06/02/2025,12-3456789,01,1,9503.00.0073,0.00,"10,000.00",Liquidated,12/01/2026
8SP-0123456-7,06/02/2025,12-3456789,01,1,9503.00.0073,0.00,"10,000.00",Liquidated,12/01/2026
812345678,02/10/2026,12-3456789,01,1,9903.02.20,150.00,1000,Unliquidated,
812345678,02/10/2026,12-3456789,01,1,4202.92.0807,176.00,1000,Unliquidated,
8SP-9999999,02/10/2026,12-3456789,01,1,9903.02.20,99.00,1000,Unliquidated,
,,,,,,"$3,425.00",,,
`;
describe("reading a customs report", () => {
  const got = importRows(readText(report), { asOf });
  it("skips the title rows and finds the columns", () => expect(got.entries.map((e) => e.number)).toEqual(["8SP01234567", "00812345678"]));
  it("counts repeated rows and totals once", () => {
    expect(got.counted.duty).toBe(332_600);
    expect(got.notes.join(" ")).toMatch(/appeared twice/);
    expect(got.notes.join(" ")).toMatch(/total or empty/);
    expect(got.notes.join(" ")).toMatch(/leading zeros/);
  });
  it("names the row it could not read", () => expect(got.problems).toEqual([expect.objectContaining({ row: 10, field: "entry" })]));
  it("accounts for every row", () => expect(got.counted.used + got.counted.skipped).toBe(got.counted.rows));
  it("reads the status and date", () => expect(got.entries[0]).toMatchObject({ liquidation: "liquidated", liquidationDate: "2026-12-01", entryDate: "2025-06-02", type: "01" }));
  it("tells you which column is missing", () => expect(() => importRows([["Entry Number", "Entry Date", "HTS Number"], ["1", "2", "3"]], { asOf })).toThrow(/"Duty paid"/));
  it("knows other names and never takes the rate for the duty", () => expect(matchColumns(["HTSUS", "entry no.", "Duty Rate", "Duty", "Liq. Date", "COO"])).toEqual({ hts: 0, entry: 1, rate: 2, duty: 3, liquidationDate: 4, origin: 5 }));
  it("works out lines by order, whichever side the goods are on", () => {
    const t = (list: string[]) => importRows([["Entry Number", "Entry Date", "HTS Number", "Duty"], ...list.map((h) => ["8SP01234567", "6/2/2025", h, "1"])], { asOf }).entries[0].rows.map((r) => r.line);
    expect(t(["9903.01.24", "9903.01.25", "9503.00.0073", "9903.01.24", "4202.92.0807"])).toEqual([1, 1, 1, 2, 2]);
    expect(t(["9503.00.0073", "9903.01.24", "9903.01.25", "4202.92.0807", "9903.01.24"])).toEqual([1, 1, 1, 2, 2]);
  });
  it("fills an entry number left blank under a merged cell", () => expect(importRows([["Entry Number", "Entry Date", "HTS Number", "Duty"], ["8SP01234567", "6/2/2025", "9903.01.24", "5"], ["", "", "9903.01.25", "6"]], { asOf }).entries[0].rows).toHaveLength(2));
  it("says when liquidation is missing", () => { const r = importRows([["Entry Number", "Entry Date", "HTS Number", "Duty"], ["8SP01234567", "6/2/2025", "9903.01.24", "5"]], { asOf }); expect(r.entries[0].liquidation).toBe("unknown"); expect(r.notes.join()).toMatch(/Add both fields/); });
  it("reads tabs, semicolons and commas inside quotes", () => {
    expect(readText('a\tb\n1\t"x, y"')).toEqual([["a", "b"], ["1", "x, y"]]);
    expect(readText('\uFEFFa;b\r\n"say ""hi""";2')).toEqual([["a", "b"], ['say "hi"', "2"]]);
  });
});
describe("Excel files", () => {
  it("gives back what it wrote, zeros and all", () => {
    const rows = [["Entry Number", "Duty"], ["00812345678", 12.5], ["=1+1 & <b>", 0]];
    expect(readXlsx(writeXlsx([{ name: "A", rows }, { name: "B", rows: [["x"]] }]))).toEqual([{ name: "A", rows: rows.map((r) => r.map(String)) }, { name: "B", rows: [["x"]] }]);
  });
  it("explains a broken file", () => expect(() => readXlsx(new Uint8Array([80, 75, 3, 4, 1]))).toThrow(/could not open/));
});
describe("a newer report", () => {
  const em = (h: string) => h.startsWith("990301") || h.startsWith("990302");
  it("keeps what was paid after customs takes the tariff off", () => {
    const { entry: e, kept } = mergeEntry(entry(), entry({ rows: [row("9503.00.0073", 0)], liquidation: "liquidated", liquidationDate: "2026-12-20" }), em);
    expect(kept).toBe(200_000);
    expect(e).toMatchObject({ liquidation: "liquidated", liquidationDate: "2026-12-20" });
    expect(e.rows.filter((r) => em(r.hts))).toHaveLength(1);
  });
  it("otherwise takes the new figures", () => expect(mergeEntry(entry(), entry({ rows: [row("9903.01.24", 1)] }), em)).toMatchObject({ kept: 0, entry: { rows: [{ duty: 100 }] } }));
});
describe("the refund file", () => {
  const rules = readRules();
  it("is one column with customs' title, no repeats, zeros kept", () => expect(capeFiles(["8SP01234567", "00812345678", "8SP01234567"], rules)).toEqual([{ name: "refund-declaration.csv", entries: ["00812345678", "8SP01234567"], text: "Entry Number\r\n00812345678\r\n8SP01234567\r\n" }]));
  it("splits at 9,999", () => expect(capeFiles(Array.from({ length: 10_000 }, (_, i) => `8SP${String(i).padStart(8, "0")}`), rules).map((f) => f.entries.length)).toEqual([9999, 1]));
  it("won't write a number customs would refuse", () => expect(() => capeFiles(["8SP-0123456-7"], rules)).toThrow(/not 11/));
});
