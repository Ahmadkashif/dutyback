import type { Rules } from "./rules.ts";
import type { Authority, Entry, TariffRow } from "./types.ts";

export const dots = (hts: string) => [hts.slice(0, 4), hts.slice(4, 6), hts.slice(6)].filter(Boolean).join(".");
const plain = (code: string) => code.replaceAll(".", "");
const starts = (hts: string, codes: string[]) => codes.some((c) => hts.startsWith(plain(c)));

const within = (hts: string, from: string, through: string) => hts.length >= 8 && plain(from) <= hts.slice(0, 8) && hts.slice(0, 8) <= plain(through);

/** Which law a duty rests on. That decides whether and how it can come back. */
export function authority(hts: string, rules: Pick<Rules, "ieepaCodes" | "forcedCodes" | "special">): Authority {
  if (!/^99/.test(hts)) return "ordinary";
  if (starts(hts, rules.ieepaCodes)) return "emergency";
  if (starts(hts, ["9903.03"])) return "surcharge";
  if (starts(hts, ["9903.88", "9903.91", "9903.92"])) return "china";
  // Ranges, not starts: unrelated tariffs and exemptions share the first digits.
  if (within(hts, rules.forcedCodes.from, rules.forcedCodes.through)) return "forced-labor";
  return rules.special.find((g) => g.numbers.some(([from, through]) => within(hts, from, through)))?.group ?? "other-special";
}
export const authorityName: Record<Authority, string> = {
  emergency: "Emergency tariff (IEEPA)", surcharge: "Temporary surcharge (section 122)", china: "China tariff (section 301)", "forced-labor": "Forced-labor tariff (section 301)",
  brazil: "Brazil tariff (section 301)", nicaragua: "Nicaragua tariff (section 301)", metals: "Steel, aluminum or copper tariff (section 232)", autos: "Car and truck tariff (section 232)",
  wood: "Wood and furniture tariff (section 232)", chips: "Semiconductor tariff (section 232)", medicine: "Medicine tariff (section 232)", solar: "Solar and polysilicon tariff (section 232)",
  drones: "Drone tariff (section 232)", quartz: "Quartz surface tariff (section 203)", "other-special": "Other special tariff", ordinary: "Ordinary duty",
};
export const noDuty = () => Object.fromEntries(Object.keys(authorityName).map((a) => [a, 0])) as Record<Authority, number>;

export function dutyByAuthority(entry: Entry, rules: Rules): Record<Authority, number> {
  const out = noDuty();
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
