import { addDays, type Day, daysBetween } from "../engine/dates.ts";
import { buildLedger } from "../engine/ledger.ts";
import type { Entry } from "../engine/types.ts";
import { rules } from "./book.ts";

/** One stack on the quay. `age` is days since liquidation; null means customs has not liquidated the entry. */
export type Stack = { goods: string; amount: number; age: number | null };
export type Harbour = { today: Day; span: number; box: number; stacks: Stack[]; /** For each day from today: what the engine says can be filed for. */ file: number[]; past: number[]; on: boolean[][] };

/** Tariff dollars one drawn container stands for, in cents. */
export const BOX = 150_000;
const made: [string, number, number | null][] = [["Lamps", 2, null], ["Chairs", 1, null], ["Towels", 1, 5], ["Toy trains", 3, 27], ["Desks", 2, 49], ["Shirts", 4, 71], ["Puzzles", 2, 126]];

/** A made-up importer's entries, put through the real ledger once for each day the visitor can choose. */
export function harbour(today: Day, span = 85): Harbour {
  const entries: Entry[] = made.map(([, boxes, age], i) => ({
    number: `8SP000500${i}${i}`, importer: null, type: "01", entryDate: "2026-01-15", paidDate: null, reconciliation: null, asOf: today,
    liquidation: age === null ? "extended" : "liquidated", liquidationDate: age === null ? null : addDays(today, -age),
    rows: [{ line: 1, hts: "99030124", duty: boxes * BOX, value: boxes * BOX * 5, rate: 20, origin: "CN", claim: "", description: null }],
  }));
  const file: number[] = [], past: number[] = [], on: boolean[][] = [];
  for (let n = 0; n <= span; n++) {
    const { findings } = buildLedger({ entries, profile: { importers: [], corporation: true, bankReady: "yes", ownLawsuit: false, exported: {} }, facts: {}, claims: [] }, addDays(today, n), rules);
    const act = new Set(findings.filter((f) => f.route.startsWith("refund") && f.standing === "act").map((f) => f.entry));
    on.push(entries.map((e) => act.has(e.number)));
    file.push(entries.reduce((sum, e, i) => sum + (on[n][i] ? made[i][1] * BOX : 0), 0));
    past.push(entries.reduce((sum, e, i) => sum + (on[n][i] ? 0 : made[i][1] * BOX), 0));
  }
  return { today, span, box: BOX, file, past, on, stacks: entries.map((e, i) => ({ goods: made[i][0], amount: made[i][1] * BOX, age: e.liquidationDate ? daysBetween(e.liquidationDate, today) : null })) };
}
