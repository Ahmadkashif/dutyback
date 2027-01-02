import { describe, expect, it } from "vitest";
import { importRows } from "@/engine/import";
import { buildLedger } from "@/engine/ledger";
import { readRules } from "@/engine/rules";
import type { Entry } from "@/engine/types";
import { sampleRows } from "@/product/seed";
import { entry, me, row } from "./build";

const rules = readRules(), day = "2027-01-05", none = { ...me, importers: [] as string[] };
const book = (entries: Entry[], importers: string[] = []) => buildLedger({ entries, profile: { ...none, importers }, facts: {}, claims: [] }, day, rules);
const sample = importRows(sampleRows(day), { asOf: day }).entries;

describe("whose entries they are", () => {
  it("counts no entry as the user's own while a report names two importers and nobody said which one is theirs", () => {
    const { findings, totals } = book(sample);
    expect(totals.fileNow).toBe(0);
    expect(totals.entries).toBe(15);
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) expect(f, f.key).toMatchObject({ route: "refund-check", standing: "check", title: "Is this importer number yours?" });
    // The closest date is shown all the same: the trains have six days left.
    expect(findings[0]).toMatchObject({ amount: 429_000, actBy: "2027-01-11" });
  });
  it("still shows the last day to protest an entry that is past the quick route", () => {
    expect(book(sample).findings.find((f) => f.entry === "8SP00041086")).toMatchObject({ amount: 507_000, deadline: "2027-02-26", deadlineWhy: "180 days after liquidation on August 30, 2026" });
  });
  it("gives the sums of the sample once the number is known, without the courier's $192", () => {
    const { findings, totals } = book(sample, ["12-3456789"]);
    expect(totals.fileNow).toBe(2_099_300);
    expect(findings.filter((f) => f.standing === "act" && f.route === "refund-now")).toHaveLength(7);
    expect(findings.find((f) => f.entry.startsWith("Q42"))).toMatchObject({ amount: 19_200, standing: "check", title: "Another company is the importer of record" });
    expect(Object.values(totals.paidDuty).reduce((a, b) => a + b, 0)).toBeGreaterThan(3_214_400);
    expect(totals.paidDuty.emergency).toBe(3_214_400);
  });
  it("asks nothing when every entry names the same importer, however it is typed, or none at all", () => {
    const at = (number: string, importer: string | null) => entry({ number, importer, entryDate: "2026-02-10" });
    for (const pair of [["12-3456789", "123456789"], [null, null], ["12-3456789", null]] as const) expect(book([at("8SP01234567", pair[0]), at("8SP01234575", pair[1])]).findings.map((f) => f.route)).toEqual(["refund-now", "refund-now"]);
  });
  it("leaves an entry without a number as it was, and holds back every other kind of money on the rest", () => {
    const x = book([entry({ number: "8SP01234567", importer: null, entryDate: "2026-02-10" }), entry({ number: "8SP01234575", importer: "12-3456789", entryDate: "2026-08-10", rows: [row("9903.88.03", 1600), row("9403.99.5005", 0)] }), entry({ number: "8SP01234583", importer: "98-7654321", entryDate: "2026-02-10" })]);
    expect(x.findings.map((f) => `${f.entry} ${f.route}`).sort()).toEqual(["8SP01234567 refund-now", "8SP01234583 refund-check"]);
  });
});
