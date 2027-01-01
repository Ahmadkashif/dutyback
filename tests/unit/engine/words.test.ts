import { describe, expect, it } from "vitest";
import { correctionsOn, findingsFor, refusalNext } from "@/engine/findings";
import { exclusions, readRules } from "@/engine/rules";
import { exclusionsNow, lookFor, rulesExclusions } from "@/product/look-for";
import { entry, me, row } from "./build";

const rules = readRules(), china = (day: string, x = exclusions) => lookFor(day, rules, x).find((r) => r.hts === "9903.88")!.back;
const until = (through: string, other = through): typeof exclusions => ({ ...exclusions, headings: { "9903.88.69": { from: "2024-06-15", through }, "9903.88.70": { from: "2024-01-01", through: other } } });

describe("what the pages say about the China tariff exclusions", () => {
  it("names the number and the last day while they are in force", () => {
    for (const day of ["2027-01-01", "2027-01-09"]) expect(china(day)).toBe("178 exclusions are in force through January 9, 2027. We check your tariff numbers against all of them and show you the official wording.");
    expect(rulesExclusions("2027-01-09")).toBe("All 178 exclusions in force through January 9, 2027, taken from the official notices on December 31, 2026.");
  });
  it("says that they ended from the next day on", () => {
    for (const day of ["2027-01-10", "2028-05-01"]) expect(china(day)).toBe("The last of 178 exclusions ended on January 9, 2027. We still check your older entries against all of them and show you the official wording.");
    expect(rulesExclusions("2027-01-10")).toBe("All 178 exclusions, taken from the official notices on December 31, 2026. The last of them ended on January 9, 2027.");
  });
  it("follows the data when they are extended, or when only some are", () => {
    expect(china("2027-01-10", until("2027-04-09"))).toMatch(/^178 exclusions are in force through April 9, 2027\./);
    expect(china("2027-01-09", until("2027-04-09", "2027-01-09"))).toMatch(/^178 exclusions are in force through January 9, 2027\./);
    expect(china("2027-01-10", until("2027-04-09", "2027-01-09"))).toMatch(/^164 exclusions are in force through April 9, 2027\./);
    expect(exclusionsNow("2027-01-10", until("2027-04-09", "2027-01-09"))).toEqual({ live: 164, all: 178, through: "2027-04-09" });
  });
});

describe("an exclusion that ended", () => {
  const e = (entryDate: string) => entry({ entryDate, asOf: "2027-02-01", rows: [row("9903.88.03", 1600), row("9403.99.5005", 0)] });
  const routes = (entryDate: string) => findingsFor(e(entryDate), { today: "2027-02-01", rules, profile: me, facts: undefined, claims: undefined }).map((f) => f.route);
  it("is offered for goods entered on its last day", () => expect(routes("2027-01-09")).toEqual(["exclusion"]));
  it("is not offered for goods entered later", () => { for (const day of ["2027-01-10", "2027-01-31"]) expect(routes(day)).toEqual([]); });
  it("is never offered for any of the tariff numbers on the list", () => {
    for (const x of exclusions.items) for (const code of x.codes) for (const duty of x.duty)
      expect(correctionsOn(entry({ entryDate: "2027-01-10", rows: [row(duty, 1600), row(code, 0)] }), rules).filter((c) => c.route === "exclusion"), `${code} ${duty}`).toEqual([]);
  });
});

describe("other dates and counts in the texts", () => {
  const old = (day: string, r = rules) => lookFor(day, r).find((x) => x.hts.startsWith("The same"))!;
  it("says what customs still has to do for old entries, and then what it had to do", () => {
    expect(old("2027-03-18").back).toBe("A court order of December 18, 2026 opens these to importers who never sued. Customs has until about March 2027 to be ready, and the government may appeal.");
    expect(old("2027-03-19").back).toBe("A court order of December 18, 2026 opens these to importers who never sued. Customs had until about March 2027 to be ready, and the government may appeal.");
    expect(old("2027-03-19", { ...rules, classOpen: true })).toMatchObject({ stamp: "File now", back: "A court order of December 18, 2026 opened these to importers who never sued. Your broker can file now, and the government may appeal." });
  });
  it("does the same in the ledger", () => {
    const next = (today: string) => findingsFor(entry({ liquidation: "liquidated", liquidationDate: "2026-07-03", asOf: today }), { today, rules, profile: me, facts: undefined, claims: undefined })[0].next;
    expect(next("2027-03-18")).toBe("Get ready and wait. Customs is due to say by March 18, 2027 that it can take this claim.");
    expect(next("2027-03-19")).toBe("Get ready and wait. Customs was due to say by March 18, 2027 that it can take this claim. Ask your broker whether it has.");
  });
  it("takes the other numbers from the rules", () => {
    const text = (r = rules) => lookFor("2027-01-01", r).map((x) => x.back).join("\n");
    expect(text()).toContain("The lower rate can often be claimed up to a year after import, when your supplier can prove the origin.");
    expect(text()).toContain("Up to 99 percent of some duties can come back for five years. We work out how much is worth asking about.");
    expect(text({ ...rules, ftaYears: 2, drawbackYears: 3, drawbackShare: 0.9 })).toMatch(/up to two years after import[^]*Up to 90 percent of some duties can come back for three years/);
    expect(refusalNext("FINAL LIQUIDATION")).toBe("It was liquidated more than 80 days ago. Keep it for the old-entry route under the December court order, and ask about a protest if it is inside 180 days.");
  });
});
