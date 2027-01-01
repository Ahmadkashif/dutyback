import { describe, expect, it, test } from "vitest";
import { correctionsOn, exclusionsFor, findingsFor, refusalNext } from "@/engine/findings";
import { buildLedger } from "@/engine/ledger";
import { facts, readRules, exclusions } from "@/engine/rules";
import type { Claim, Entry, EntryFacts, Profile, Route, Standing } from "@/engine/types";
import { entry, me, row } from "./build";

const rules = readRules();
const today = "2026-12-31";
const run = (e: Partial<Entry> = {}, x: { profile?: Partial<Profile>; facts?: EntryFacts; claims?: Claim[]; today?: string; rules?: Partial<typeof rules> } = {}) =>
  findingsFor(entry(e), { today: x.today ?? today, rules: { ...rules, ...x.rules }, profile: { ...me, ...x.profile }, facts: x.facts, claims: x.claims });
const one = (route: Route, ...a: Parameters<typeof run>) => { const f = run(...a).filter((x) => x.route === route); expect(f, `one ${route}`).toHaveLength(1); return f[0]; };
const liquidated = (liquidationDate: string | null, more: Partial<Entry> = {}): Partial<Entry> => ({ liquidation: "liquidated", liquidationDate, ...more });

describe("emergency tariff refund", () => {
  // Every date below was counted by hand from the rule, with today as 31 December 2026.
  const cases: [string, Partial<Entry>, Route, Standing, string | null][] = [
    ["liquidated today", liquidated("2026-12-31"), "refund-now", "act", "2027-03-21"],
    ["liquidated 80 days ago: last day", liquidated("2026-10-12"), "refund-now", "act", "2026-12-31"],
    ["liquidated 81 days ago: too late for the quick route, protest still open", liquidated("2026-10-11"), "refund-old", "decide", "2027-04-09"],
    ["liquidated 180 days ago: last day to protest", liquidated("2026-07-04"), "refund-old", "decide", "2026-12-31"],
    ["liquidated 181 days ago: wait for the court route", liquidated("2026-07-03"), "refund-old", "wait", null],
    ["liquidated, date missing", liquidated(null), "refund-check", "check", null],
    ["no liquidation columns", { liquidation: "unknown" }, "refund-check", "check", null],
    ["extended", { liquidation: "extended" }, "refund-now", "act", null],
    ["suspended", { liquidation: "suspended" }, "refund-now", "act", null],
    ["open, entered under a year ago", { entryDate: "2026-02-10" }, "refund-now", "act", null],
    ["report says open but the year has passed", { entryDate: "2025-11-20" }, "refund-check", "check", "2027-02-08"],
    ["scheduled date has passed since the report", { entryDate: "2026-02-10", liquidationDate: "2026-12-21", asOf: "2026-12-01" }, "refund-check", "check", "2027-03-11"],
    ["warehouse entry", { type: "21", entryDate: "2026-02-10" }, "refund-check", "check", null],
    ["entered the day customs stopped collecting", { entryDate: "2026-02-24" }, "refund-check", "check", null],
    ["entered on the last day", { entryDate: "2026-02-23" }, "refund-now", "act", null],
  ];
  test.each(cases)("%s", (_, e, route, standing, deadline) => {
    const f = one(route, e);
    expect(f).toMatchObject({ standing, deadline, amount: 200_000, amountKind: "paid" });
  });
  it("shows the last weekday to act, not the Sunday", () => expect(one("refund-now", liquidated("2026-12-31"))).toMatchObject({ deadline: "2027-03-21", actBy: "2027-03-19" }));
  it("does not offer a claim on another company's entry", () => {
    const f = one("refund-check", { importer: "98-7654321", entryDate: "2026-02-10" });
    expect(f.title).toMatch(/Another company/);
    expect(run({ importer: "98-7654321", entryDate: "2026-02-10" })).toHaveLength(1);
  });
  it("matches importer numbers however they are typed", () => expect(run({ importer: "123456789", entryDate: "2026-02-10" })[0].route).toBe("refund-now"));
  it("sends people with their own lawsuit to their lawyer", () => expect(one("refund-own-case", liquidated("2026-05-01"), { profile: { ownLawsuit: true } }).standing).toBe("decide"));
  it("holds back an entry with an open protest", () => expect(one("refund-now", { entryDate: "2026-02-10" }, { facts: { openProtest: true } })).toMatchObject({ standing: "decide" }));
  it("holds back an entry on drawback", () => expect(one("refund-check", {}, { facts: { onDrawback: true } }).title).toBe("On a drawback claim"));
  it("opens old entries once the court posts the notice", () => expect(one("refund-old", liquidated("2026-07-03"), { rules: { classOpen: true } })).toMatchObject({ standing: "act", deadline: null }));
  it("warns when bank details are missing", () => expect(one("refund-now", { entryDate: "2026-02-10" }, { profile: { bankReady: "no" } }).warnings.join()).toMatch(/held/));
  it("warns when the report is old", () => expect(one("refund-now", { entryDate: "2026-02-10", asOf: "2026-12-01" }).warnings.join()).toMatch(/new report/));
  it("finds nothing when no emergency duty was paid", () => expect(run({ rows: [row("9903.01.25", 0), row("9503.00.0073", 0)] })).toEqual([]));
  it("adds every emergency row and nothing else", () => {
    const rows = [row("9903.01.24", 2000), row("9903.01.25", 1000), row("9903.88.15", 750), row("9903.03.01", 90), row("4202.92.0807", 180)];
    expect(one("refund-now", { entryDate: "2026-02-10", rows }).amount).toBe(300_000);
  });
});

describe("what happens after filing", () => {
  const e = { entryDate: "2026-02-10" };
  const claim = (state: Claim["state"], on: string, more: Partial<Claim> = {}): Claim[] => [{ entry: "8SP01234567", route: "refund", state, on, ...more }];
  it("waits while the claim is young", () => expect(one("refund-now", e, { claims: claim("accepted", "2026-11-01") }).standing).toBe("filed"));
  it("speaks up when money is late", () => expect(one("refund-now", e, { claims: claim("accepted", "2026-09-01", { reference: "C-1" }) })).toMatchObject({ standing: "late" }));
  it("spots a short payment", () => { const f = one("refund-now", e, { claims: claim("paid", "2026-12-01", { paid: 150_000 }) }); expect(f.standing).toBe("late"); expect(f.next).toContain("$1,500.00 of $2,000.00"); });
  it("closes a full payment with interest", () => expect(one("refund-now", e, { claims: claim("paid", "2026-12-01", { paid: 212_345 }) }).standing).toBe("paid"));
  it("explains a refusal in customs' own words", () => expect(one("refund-now", e, { claims: claim("rejected", "2026-12-01", { reason: "PROTEST ON ENTRY" }) }).next).toMatch(/withdraw the protest/));
  test.each(["ENTRY SUMMARY IS IN FINAL LIQUIDATION STATUS", "NO IEEPA HTS ON ENTRY", "ENTRY ON DRAWBACK", "ENTRY TYPE NOT ALLOWED", "RECON ALREADY FILED FOR ENTRY SUMMARY", "ACCOUNT MISMATCH", "FILER CODE NOT MATCHING", "UNABLE TO CALCULATE DUTY", "HTS RELATIONSHIP MISMATCH", "INVALID HTS"])("knows %s", (r) => expect(refusalNext(r)).not.toMatch(/what customs needs/));
});

describe("mistakes worth fixing", () => {
  const goods = (hts: string, duty = 0, more = {}) => row(hts, duty, more);
  it("finds a China exclusion for the exact number and list", () => {
    const f = one("exclusion", { entryDate: "2026-06-01", rows: [row("9903.88.03", 2500), goods("9403.99.5005")] });
    expect(f).toMatchObject({ amount: 250_000, amountKind: "upto", standing: "check", deadline: "2027-03-27" }); // 314 days to 11 Apr 2027, less 15; 300 days is 28 Mar
    expect(f.estimated).toBe(true);
  });
  it("needs the right list, date and no exclusion already used", () => {
    expect(exclusionsFor("9403995005", "99038801", "2026-06-01")).toHaveLength(0);
    expect(exclusionsFor("9403995005", "99038803", "2024-06-14")).toHaveLength(0);
    expect(exclusionsFor("9403995005", "99038803", "2027-01-10")).toHaveLength(0);
    expect(exclusionsFor("9403995005", "99038803", "2027-01-09")).toHaveLength(1);
    expect(correctionsOn(entry({ entryDate: "2026-06-01", rows: [row("9903.88.03", 2500), row("9903.88.69", 0), goods("9403.99.5005")] }), rules)).toEqual([]);
  });
  it("uses a protest once liquidated, and closes it when late", () => {
    const rows = [row("9903.88.03", 2500), goods("9403.99.5005")];
    expect(one("exclusion", liquidated("2026-08-01", { rows })).deadline).toBe("2027-01-28");
    expect(one("exclusion", liquidated("2026-06-01", { rows }))).toMatchObject({ standing: "closed", deadline: null });
  });
  it("uses the scheduled liquidation date when the report has one", () => expect(one("exclusion", { entryDate: "2026-06-01", liquidationDate: "2027-02-26", rows: [row("9903.88.03", 2500), goods("9403.99.5005")] })).toMatchObject({ deadline: "2027-02-11", estimated: false }));
  it("catches duty above rate times value", () => expect(one("correct", { entryDate: "2026-06-01", rows: [row("9903.88.15", 2500, { rate: 7.5 }), goods("4202.92.0807", 0)] })).toMatchObject({ amount: 175_000 }));
  it("lets rounding pass", () => expect(correctionsOn(entry({ rows: [row("4202.92.0807", 1760.4, { rate: 17.6 })] }), rules)).toEqual([]));
});

describe("lasting routes", () => {
  it("offers a late trade agreement claim for one year", () => {
    const rows = [row("6109.10.0012", 1650, { origin: "MX" })];
    expect(one("agreement", { entryDate: "2026-01-15", rows })).toMatchObject({ amount: 165_000, deadline: "2027-01-15", standing: "check" });
    expect(one("agreement", { entryDate: "2025-12-30", rows })).toMatchObject({ standing: "closed" });
    expect(run({ entryDate: "2026-01-15", rows: [row("6109.10.0012", 1650, { origin: "AU" })] })).toEqual([]);
    expect(run({ entryDate: "2026-01-15", rows: [row("6109.10.0012", 1650, { origin: "MX", claim: "S" })] })).toEqual([]);
  });
  it("works out drawback on ordinary and China duty, not metals, and warns about order", () => {
    const f = one("drawback", { entryDate: "2026-01-15", rows: [row("9903.01.24", 1000), row("9903.88.03", 2500), row("9903.81.90", 5000), row("7326.90.8688", 290)] }, { profile: { exported: { "7326908688": 50 } } });
    expect(f.amount).toBe(Math.floor((250_000 + 29_000) * 0.5 * 0.99));
    expect(f.deadline).toBe("2031-01-15");
    expect(f.warnings.join()).toMatch(/refund first/);
  });
  it("keeps the surcharge apart, as money still in court", () => {
    expect(one("surcharge", liquidated("2026-12-01", { entryDate: "2026-03-10", rows: [row("9903.03.01", 1000)] }))).toMatchObject({ standing: "decide", deadline: "2027-05-30", amountKind: "upto" });
    expect(one("surcharge", { entryDate: "2026-06-10", rows: [row("9903.03.01", 1000)] }).standing).toBe("wait");
  });
});

describe("the ledger", () => {
  const book = { profile: me, facts: {}, claims: [] as Claim[], entries: [
    entry({ number: "8SP00000001", ...liquidated("2026-10-20") }), entry({ number: "8SP00000002", entryDate: "2026-02-10" }),
    entry({ number: "8SP00000003", ...liquidated("2026-05-01") }), entry({ number: "8SP00000004", entryDate: "2026-06-01", rows: [row("9903.88.03", 9999), row("9403.99.5005", 0)] }),
  ] };
  it("puts the nearest date first and never adds possible money to owed money", () => {
    const { findings, totals } = buildLedger(book, today, rules);
    expect(findings.map((f) => f.entry.at(-1))).toEqual(["1", "4", "2", "3"]);
    expect(totals).toMatchObject({ fileNow: 400_000, waiting: 200_000, decide: 0, maybe: 999_900, nextDate: "2027-01-08" });
    expect(totals.paidDuty).toMatchObject({ emergency: 600_000, china: 999_900 });
  });
  it("counts every emergency dollar in exactly one place", () => {
    const { totals: t } = buildLedger({ ...book, claims: [{ entry: "8SP00000001", route: "refund", state: "filed", on: "2026-12-30" }] }, today, rules);
    expect(t.fileNow + t.decide + t.waiting + t.filed).toBe(t.paidDuty.emergency);
  });
});

describe("the rules file", () => {
  it("gives every rule a source and a check date", () => { for (const f of facts) { expect(f.source.url, f.id).toMatch(/^https:/); expect(f.checked, f.id).toMatch(/^202[67]-/); } });
  it("cites only rules that exist", () => { const ids = new Set(facts.map((f) => f.id)); const { findings } = buildLedger({ profile: { ...me, exported: { "9503000073": 10 } }, facts: {}, claims: [], entries: [entry(), entry(liquidated("2026-09-01")), entry(liquidated("2026-12-01")), entry({ rows: [row("9903.03.01", 5)] })] }, today, rules); for (const f of findings) for (const r of f.rules) expect(ids.has(r), r).toBe(true); });
  it("has all 178 exclusions the government says are in force", () => { expect(exclusions.items).toHaveLength(178); for (const x of exclusions.items) for (const c of x.codes) expect(c).toMatch(/^\d{4}\.\d{2}\.\d{4}$/); });
});
