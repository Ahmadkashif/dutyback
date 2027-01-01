import type { Rules } from "./rules.ts";
import type { Authority, Entry, TariffRow } from "./types.ts";

export const dots = (hts: string) => [hts.slice(0, 4), hts.slice(4, 6), hts.slice(6)].filter(Boolean).join(".");
const plain = (code: string) => code.replaceAll(".", "");
const starts = (hts: string, codes: string[]) => codes.some((c) => hts.startsWith(plain(c)));

/** Which law a duty rests on. That decides whether and how it can come back. */
export function authority(hts: string, rules: Pick<Rules, "ieepaCodes" | "forcedCodes">): Authority {
  if (!/^99/.test(hts)) return "ordinary";
  if (starts(hts, rules.ieepaCodes)) return "emergency";
  if (starts(hts, ["9903.03"])) return "surcharge";
  if (starts(hts, ["9903.88", "9903.91", "9903.92"])) return "china";
  // A range, not a start: the numbers before it are the Brazil tariffs, and the numbers after it are exemptions.
  if (hts.length >= 8 && plain(rules.forcedCodes.from) <= hts.slice(0, 8) && hts.slice(0, 8) <= plain(rules.forcedCodes.through)) return "forced-labor";
  if (starts(hts, ["9903.74", "9903.76", "9903.78", "9903.80", "9903.81", "9903.85", "9903.94"])) return "metals";
  return "other-special";
}
export const authorityName: Record<Authority, string> = {
  emergency: "Emergency tariff (IEEPA)", surcharge: "Temporary surcharge (section 122)", china: "China tariff (section 301)", "forced-labor": "Forced-labor tariff (section 301)",
  metals: "Steel, metals, autos, lumber (section 232)", "other-special": "Other special tariff", ordinary: "Ordinary duty",
};

export function dutyByAuthority(entry: Entry, rules: Rules): Record<Authority, number> {
  const out: Record<Authority, number> = { emergency: 0, surcharge: 0, china: 0, "forced-labor": 0, metals: 0, "other-special": 0, ordinary: 0 };
  for (const r of entry.rows) out[authority(r.hts, rules)] += r.duty;
  return out;
}

export type Line = { line: number; rows: TariffRow[]; goods: TariffRow | null };
/** Groups rows into entry lines. The goods row is the last one that is not a special tariff number. */
export function linesOf(entry: Entry): Line[] {
  const map = new Map<number, TariffRow[]>();
  for (const r of entry.rows) map.set(r.line, [...(map.get(r.line) ?? []), r]);
  return [...map].map(([line, rows]) => ({ line, rows, goods: rows.findLast((r) => !r.hts.startsWith("99")) ?? null }));
}
/** Goods value counted once a line. Special tariff rows repeat it, so adding the column up would double it. */
export const goodsValue = (entry: Entry) => linesOf(entry).reduce((n, l) => n + (l.goods?.value ?? l.rows.find((r) => r.value)?.value ?? 0), 0);
