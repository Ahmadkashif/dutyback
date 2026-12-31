import { describe, expect, it, test } from "vitest";
import { addDays, addWorkingDays, addYears, daysBetween, lastWeekday, readDay } from "@/engine/dates";
import { readEntryNumber, readHts, readMoney, readRate } from "@/engine/import";
import { interest } from "@/engine/interest";
import { readRules } from "@/engine/rules";

const rules = readRules();

describe("dates", () => {
  // Counted by hand on a calendar.
  test.each([["2026-07-04", 180, "2026-12-31"], ["2026-10-12", 80, "2026-12-31"], ["2026-12-18", 60, "2027-02-16"], ["2027-02-16", 30, "2027-03-18"], ["2024-02-28", 1, "2024-02-29"], ["2025-02-28", 1, "2025-03-01"]])("%s plus %i days is %s", (from, n, to) => {
    expect(addDays(from, n)).toBe(to);
    expect(daysBetween(from, to)).toBe(n);
  });
  it("reads a leap day one year on as 28 February, the earlier date", () => expect(addYears("2024-02-29", 1)).toBe("2025-02-28"));
  it("moves a weekend deadline back to Friday, never forward", () => {
    expect(lastWeekday("2027-01-02")).toBe("2027-01-01"); // Saturday
    expect(lastWeekday("2027-01-03")).toBe("2027-01-01"); // Sunday
    expect(lastWeekday("2027-01-04")).toBe("2027-01-04");
  });
  it("counts working days over a weekend", () => expect(addWorkingDays("2025-06-06", 10)).toBe("2025-06-20"));
  test.each([["2/14/2026", "2026-02-14"], ["02/14/26", "2026-02-14"], ["2026-02-14", "2026-02-14"], ["20260214", "2026-02-14"], ["14-Feb-2026", "2026-02-14"], ["Feb 14, 2026", "2026-02-14"], ["46067", "2026-02-14"], ["2026-02-14 00:00:00", "2026-02-14"], ["2/14/2026 12:00:00 AM", "2026-02-14"]])("reads %s", (given, day) => expect(readDay(given)).toBe(day));
  test.each(["", "13/13/2026", "2026-02-30", "soon", "12", null, "0"])("does not guess at %s", (given) => expect(readDay(given)).toBeNull());
});

describe("numbers in reports", () => {
  test.each([["$1,234.50", 123450], ["1234.5", 123450], ["(12.00)", -1200], ["-3", -300], ["FREE", 0], ["1.005", 101], ["0", 0]])("money %s", (g, c) => expect(readMoney(g)).toBe(c));
  test.each(["", "abc", "1.2.3", "12 percent"])("not money: %s", (g) => expect(readMoney(g)).toBeNull());
  test.each([["25%", 25], ["0.25", 25], ["10", 10], ["Free", 0], ["2.6%", 2.6], ["0.026", 2.6]])("rate %s", (g, r) => expect(readRate(g)).toBe(r));
  test.each([["9903.01.24", "99030124"], ["6307.90.9889", "6307909889"], ["304725000", "0304725000"], ["8471", "8471"]])("tariff number %s", (g, h) => expect(readHts(g)).toBe(h));
  it("refuses a tariff number a spreadsheet has rounded", () => expect(readHts("6.30791E+09")).toBeNull());
  it("reads entry numbers with or without dashes", () => {
    expect(readEntryNumber("8SP-0123456-7")).toEqual({ number: "8SP01234567", repaired: false });
    expect(readEntryNumber("'00812345678")).toEqual({ number: "00812345678", repaired: false });
  });
  it("puts back zeros a spreadsheet dropped, and says so", () => expect(readEntryNumber("812345678")).toEqual({ number: "00812345678", repaired: true }));
  test.each(["", "ABC-123", "1.23457E+10", "ABC-0123456-78"])("refuses %s", (g) => expect(readEntryNumber(g)).toHaveProperty("problem"));
});

describe("interest", () => {
  it("compounds daily at the quarter's rate", () => {
    // 6 percent, 90 days: 10,000 * ((1 + 0.06/365)^90 - 1) = 149.03, worked out apart from the code
    expect(interest(1_000_000, "2025-04-01", "2025-06-30", true, rules)).toBe(14903);
  });
  it("switches rate when the quarter changes", () => {
    // corporation: 1 Mar to 1 Apr 2026 at 6 percent (31 days), then to 1 May at 5 percent (30 days)
    const by = 1e6 * (1 + 0.06 / 365) ** 31 * (1 + 0.05 / 365) ** 30 - 1e6;
    expect(interest(1_000_000, "2026-03-01", "2026-05-01", true, rules)).toBe(Math.round(by));
  });
  it("pays people and partnerships more than corporations", () => expect(interest(1e6, "2025-03-01", "2026-03-01", false, rules)).toBeGreaterThan(interest(1e6, "2025-03-01", "2026-03-01", true, rules)));
  it("is nothing before the money was paid", () => expect(interest(1e6, "2026-05-01", "2026-05-01", true, rules)).toBe(0));
});
