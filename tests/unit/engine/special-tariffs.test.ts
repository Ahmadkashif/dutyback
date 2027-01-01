import { describe, expect, it } from "vitest";
import { authority, authorityName, dutyByAuthority } from "@/engine/classify";
import { findingsFor, questionsOn } from "@/engine/findings";
import { facts, readRules } from "@/engine/rules";
import type { Entry, TariffRow } from "@/engine/types";
import { entry, me, row } from "./build";

const rules = readRules(), today = "2026-12-31";
const law = (hts: string) => authority(hts.replaceAll(".", ""), rules);
const look = (rows: TariffRow[], more: Partial<Entry> = {}, exported: Record<string, number> = {}) => {
  const of = entry({ entryDate: "2026-12-10", rows, ...more }), ctx = { today, rules, profile: { ...me, exported } }, findings = findingsFor(of, ctx);
  return { findings, questions: questionsOn(of, findings, ctx) };
};

describe("which law a special tariff number belongs to", () => {
  // Both ends of each range, as printed in the notice.
  const groups: [string, string, string[]][] = [
    ["brazil", "Brazil tariff (section 301)", ["9903.05.01"]],
    ["nicaragua", "Nicaragua tariff (section 301)", ["9903.89.01"]],
    ["metals", "Steel, aluminum or copper tariff (section 232)", ["9903.78.01", "9903.80.01", "9903.81.87", "9903.81.99", "9903.82.02", "9903.82.26", "9903.85.02", "9903.85.67"]],
    ["autos", "Car and truck tariff (section 232)", ["9903.74.01", "9903.74.08", "9903.94.01", "9903.94.69"]],
    ["wood", "Wood and furniture tariff (section 232)", ["9903.76.01", "9903.76.24"]],
    ["chips", "Semiconductor tariff (section 232)", ["9903.79.01"]],
    ["medicine", "Medicine tariff (section 232)", ["9903.04.60", "9903.04.66"]],
    ["solar", "Solar and polysilicon tariff (section 232)", ["9903.45.40", "9903.45.50"]],
    ["drones", "Drone tariff (section 232)", ["9903.08.21", "9903.08.24"]],
    ["quartz", "Quartz surface tariff (section 203)", ["9903.45.30", "9903.45.31"]],
  ];
  it.each(groups)("%s is called %s", (group, name, numbers) => {
    for (const hts of numbers) expect(law(hts), hts).toBe(group);
    expect(authorityName[group as keyof typeof authorityName]).toBe(name);
  });
  it("leaves numbers beside those ranges as other special tariffs", () => {
    for (const hts of ["9903.04.59", "9903.04.71", "9903.05.02", "9903.05.09", "9903.05.19", "9903.05.85", "9903.08.19", "9903.08.27", "9903.45.25", "9903.45.32", "9903.45.39", "9903.45.54", "9903.89.05", "9903.90.08"]) expect(law(hts), hts).toBe("other-special");
  });
  it("gives each number to one group only", () => {
    const all = rules.special.flatMap((g) => g.numbers).sort();
    for (let i = 1; i < all.length; i++) expect(all[i][0] > all[i - 1][1], `${all[i - 1]} and ${all[i]}`).toBe(true);
    for (const g of rules.special) expect(facts.find((f) => f.id === g.rule)!.source.url, g.rule).toMatch(/govinfo\.gov|govdelivery\.com/);
  });
  it("adds each up on its own", () => {
    expect(dutyByAuthority(entry({ rows: [row("9903.05.01", 250), row("9903.82.02", 500), row("9903.76.02", 30), row("0901.21.0010", 0)] }), rules)).toMatchObject({ brazil: 25_000, metals: 50_000, wood: 3_000, "other-special": 0 });
  });
});

describe("what drawback leaves out", () => {
  /** Ordinary duty of $100 and a special tariff of $500, all of it sent out again. Only the $100 is ever counted. */
  const note = (hts: string, entryDate = "2026-12-10") => {
    const { findings, questions } = look([row(hts, 500), row("8501.31.4000", 100)], { entryDate }, { "8501314000": 100 });
    const f = findings.find((x) => x.route === "drawback")!;
    expect(f.amount, hts).toBe(9_900);
    expect(questions).toEqual([]);
    return f;
  };
  it("says steel duties were outside drawback, and that since April 6, 2026 a few are not", () => {
    expect(note("9903.81.90", "2026-04-05").warnings).toContain("Steel, aluminum and copper duties are left out. Drawback doesn't cover them.");
    const f = note("9903.82.02", "2026-04-06");
    expect(f.warnings).toContain("Steel, aluminum and copper duties are left out. Drawback covers them only for some goods from some countries, used to make something here. Ask a drawback broker.");
    expect(f.rules).toContain("s232_metals");
  });
  it("says the same of cars before and since November 1, 2025", () => {
    expect(note("9903.94.05", "2025-10-31").warnings.join()).toMatch(/Drawback doesn't cover them/);
    expect(note("9903.94.05", "2025-11-01").warnings.join()).toMatch(/only for parts you used to make something here/);
  });
  it.each([["9903.76.02", "wood and furniture"], ["9903.04.60", "medicine"], ["9903.05.01", "Brazil"]])("says drawback can cover %s", (hts, what) => {
    expect(note(hts).warnings.find((w) => w.includes(what))).toMatch(/drawback can cover .* Ask a drawback broker to check it\. It is not in this sum\.$/i);
  });
  it("says it can't come back for semiconductors", () => expect(note("9903.79.01").warnings).toContain("The semiconductor duty is left out. Drawback doesn't cover it."));
  it.each(["9903.45.40", "9903.08.21"])("says %s can only come back for some goods made into something here", (hts) => expect(note(hts).warnings.join()).toMatch(/only for some goods from some countries, used to make something here/));
  it.each(["9903.45.30", "9903.89.01"])("says the notice on %s is silent", (hts) => expect(note(hts).warnings.join()).toMatch(/doesn't say whether drawback covers it/));
  it("names what else is not counted", () => {
    expect(note("9903.03.01", "2026-06-10").warnings).toContain("The 2026 surcharge is left out. Its proclamation doesn't say whether drawback covers it. Ask a drawback broker.");
    expect(note("9903.90.08").warnings).toContain("Another special tariff is left out. Ask a drawback broker whether it can come back.");
  });
  it("is silent about duty on goods that stayed here", () => {
    const { findings } = look([row("9903.82.02", 500), row("7326.90.8688", 100), row("8501.31.4000", 100, { line: 2 })], {}, { "8501314000": 100 });
    expect(findings.find((f) => f.route === "drawback")!.warnings).toEqual([]);
  });
  it("tells you on the entry when the only duty is one that drawback can cover", () => {
    const only = (hts: string) => look([row(hts, 500), row("3004.90.9201", 0)], {}, { "3004909201": 50 });
    expect(only("9903.04.60")).toEqual({ findings: [], questions: ["Drawback can cover the medicine tariff too. Ask a drawback broker to check it."] });
    expect(only("9903.05.01").questions).toEqual(["Customs said on August 18, 2026 that drawback can cover the Brazil tariff too. Ask a drawback broker to check it."]);
    expect(only("9903.79.01").questions).toEqual([]);
  });
});

describe("clothing under CAFTA-DR", () => {
  const ask = "Textiles and clothing that enter free under CAFTA-DR don't pay the forced-labor tariff. Ask your broker: would a late claim bring that duty back too?";
  const shirts = (origin: string) => [row("9903.05.42", 880), row("6109.10.0012", 1452, { origin })];
  it.each(["CR", "DO", "SV", "GT", "HN", "NI"])("asks about clothing from %s, and adds no money", (origin) => {
    const { findings, questions } = look(shirts(origin));
    expect(findings.map((f) => [f.route, f.amount])).toEqual([["agreement", 145_200]]);
    expect(findings[0].warnings).toContain(`${ask} It is not in this sum.`);
    expect(findings[0].rules).toContain("forced_cafta");
    expect(findings[0].rules).not.toContain("forced_usmca");
    expect(questions).toEqual([]);
  });
  it("does not ask about other goods, because the notice frees only textiles and clothing", () => {
    expect(look([row("9903.05.42", 880), row("8544.30.0000", 500, { origin: "HN" })]).findings[0].warnings).toHaveLength(1);
  });
  it("asks on the entry when no ordinary duty was paid", () => {
    expect(look([row("9903.05.42", 880), row("6109.10.0012", 0, { origin: "HN" })])).toEqual({ findings: [], questions: [ask] });
  });
});
