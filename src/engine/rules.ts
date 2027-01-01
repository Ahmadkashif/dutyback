import data from "../../rules/rules.json" with { type: "json" };
import excl from "../../rules/exclusions.json" with { type: "json" };
import type { SpecialGroup } from "./types.ts";

export type Fact = { id: string; kind: "official" | "second-hand"; label: string; value: unknown; text: string; source: { title: string; url: string }; checked: string; good_through?: string };
export const facts = data.facts as Fact[];
const byId = new Map(facts.map((f) => [f.id, f]));
export function fact(id: string): Fact {
  const f = byId.get(id);
  if (!f) throw new Error(`No rule called ${id}`);
  return f;
}
/** A special tariff read in its own notice: its numbers, first to last, and what drawback does with it from each day on. */
export type Covers = "none" | "some" | "yes" | "unsaid";
export type Special = { rule: string; group: SpecialGroup; numbers: [string, string][]; drawback: { from: string; covers: Covers; says: string }[] };

const v = <T>(id: string) => fact(id).value as T;

/** The values the engine works with. All of them come from rules/rules.json. */
export const readRules = () => ({
  capeDays: v<number>("cape_days"),
  classOpen: v<boolean>("class_open"),
  classReadyBy: v<string>("class_ready_by"),
  ieepaFrom: v<string>("ieepa_from"),
  ieepaTo: v<string>("ieepa_to"),
  ieepaCodes: v<string[]>("ieepa_codes"),
  blockedTypes: v<string[]>("cape_types_blocked"),
  capeFile: v<{ header: string; max: number; length: number }>("cape_file"),
  payDays: v<[number, number]>("cape_pay_days"),
  protestDays: v<number>("protest_days"),
  pscDays: v<number>("psc_days"),
  pscBeforeLiq: v<number>("psc_before_liq"),
  liqCycle: v<number>("liq_cycle"),
  deemedYears: v<number>("deemed_years"),
  ftaYears: v<number>("fta_years"),
  fta: v<Record<string, string>>("fta_countries"),
  drawbackYears: v<number>("drawback_years"),
  drawbackShare: v<number>("drawback_share"),
  s122: v<{ from: string; through: string }>("s122_window"),
  forcedCodes: v<{ from: string; through: string; economies: number }>("forced_codes"),
  forcedUsmca: v<Record<string, string>>("forced_usmca"),
  forcedCafta: v<{ countries: string[]; chapters: [number, number] }>("forced_cafta"),
  special: facts.filter((f) => typeof f.value === "object" && f.value !== null && "group" in f.value).map((f) => ({ rule: f.id, ...(f.value as Omit<Special, "rule">) })),
  depositDays: v<number>("deposit_days"),
  rates: v<{ corporation: [string, number][]; other: [string, number][] }>("interest_rates"),
  ratesThrough: fact("interest_rates").good_through!,
});
export type Rules = ReturnType<typeof readRules>;

export type Exclusion = { id: string; heading: string; codes: string[]; text: string; duty: string[] };
export const exclusions = excl as { checked: string; sources: { title: string; url: string }[]; headings: Record<string, { from: string; through: string }>; items: Exclusion[] };
