import { describe, expect, it } from "vitest";
import { authority, authorityName, dutyByAuthority } from "@/engine/classify";
import { findingsFor, questionsOn } from "@/engine/findings";
import { readRules } from "@/engine/rules";
import type { Entry, Profile } from "@/engine/types";
import { entry, me, row } from "./build";

const rules = readRules(), today = "2026-12-31";
const law = (hts: string) => authority(hts.replaceAll(".", ""), rules);
const look = (e: Partial<Entry>, profile: Partial<Profile> = {}) => {
  const of = entry({ entryDate: "2026-08-20", ...e }), ctx = { today, rules, profile: { ...me, ...profile } }, findings = findingsFor(of, ctx);
  return { findings, questions: questionsOn(of, findings, ctx) };
};
const late = "Goods that enter free under USMCA don't pay the forced-labor tariff. Ask your broker: would a late claim bring that duty back too?";
const back = "Customs said on August 18, 2026 that drawback can cover the forced-labor tariff too. Ask a drawback broker to check it.";
const apart = " It is not in this sum.";

describe("the forced-labor tariffs of July 24, 2026", () => {
  it("are the numbers that the notice says impose a duty, and no others", () => {
    for (const hts of ["9903.05.20", "9903.05.31", "9903.05.55", "9903.05.84"]) expect(law(hts), hts).toBe("forced-labor");
    // Before them come the Brazil tariffs of July 2026. After them come the exemptions.
    for (const hts of ["9903.05.01", "9903.05.19", "9903.05.85", "9903.05.93", "9903.06.21"]) expect(law(hts), hts).toBe("other-special");
    expect(law("9903.88.15")).toBe("china");
  });
  it("have their own name and their own sum", () => {
    expect(authorityName["forced-labor"]).toBe("Forced-labor tariff (section 301)");
    expect(dutyByAuthority(entry({ rows: [row("9903.05.31", 800), row("9903.88.03", 1600), row("9403.99.5005", 0)] }), rules)).toMatchObject({ "forced-labor": 80_000, china: 160_000, "other-special": 0 });
  });
});

describe("what to ask the broker about it", () => {
  const shirts = [row("9903.05.55", 880), row("6109.10.0012", 1452, { origin: "MX" })];
  it("adds a question to a late USMCA claim, and no money", () => {
    const { findings, questions } = look({ rows: shirts });
    expect(findings.map((f) => [f.route, f.amount])).toEqual([["agreement", 145_200]]);
    expect(findings[0].warnings).toContain(late + apart);
    expect(findings[0].rules).toContain("forced_usmca");
    expect(questions).toEqual([]);
  });
  it("does not ask when there was no such tariff, or for a country outside USMCA", () => {
    expect(look({ rows: [shirts[1]] }).findings[0].warnings).toHaveLength(1);
    expect(look({ rows: [row("9903.05.73", 880), row("6109.10.0012", 1452, { origin: "KR" })] }).findings[0].warnings).toHaveLength(1);
  });
  it("does not ask once the year to claim has passed", () => {
    const old = findingsFor(entry({ entryDate: "2026-08-20", rows: shirts }), { today: "2027-08-21", rules, profile: me })[0];
    expect(old.standing).toBe("closed");
    expect(old.warnings).not.toContain(late + apart);
  });
  it("asks on the entry when the ordinary duty was free, so that no claim is listed", () => {
    const toys = [row("9903.05.55", 880), row("9503.00.0073", 0, { origin: "MX" })];
    expect(look({ rows: toys })).toEqual({ findings: [], questions: [late] });
    expect(look({ rows: [toys[0], { ...toys[1], claim: "S" }] }).questions).toEqual([]);
    expect(look({ rows: toys, importer: "98-7654321" }).questions).toEqual([]);
    expect(look({ rows: toys, entryDate: "2025-12-30" }).questions).toEqual([]);
  });
  it("adds a note to drawback, and leaves the tariff out of the sum", () => {
    const { findings, questions } = look({ rows: [row("9903.05.31", 800), row("9903.88.15", 480), row("6302.60.0020", 100)] }, { exported: { "6302600020": 50 } });
    expect(findings.map((f) => [f.route, f.amount])).toEqual([["drawback", 28_710]]); // half of $580, less 1 percent
    expect(findings[0].warnings).toContain(back + apart);
    expect(findings[0].rules).toContain("forced_drawback");
    expect(questions).toEqual([]);
  });
  it("tells you on the entry when this was the only duty on goods you sent out", () => {
    const toys = { rows: [row("9903.05.31", 800), row("9503.00.0073", 0)] };
    expect(look(toys, { exported: { "9503000073": 50 } })).toEqual({ findings: [], questions: [back] });
    expect(look(toys).questions).toEqual([]);
  });
});
