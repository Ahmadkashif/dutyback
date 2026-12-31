import { authority } from "../src/engine/classify.ts";
import { daysBetween } from "../src/engine/dates.ts";
import { findingsFor } from "../src/engine/findings.ts";
import { importRows } from "../src/engine/import.ts";
import { readRules } from "../src/engine/rules.ts";
import type { Entry } from "../src/engine/types.ts";
import { type Case, cases, TODAY } from "./cases.ts";

const rules = readRules(), d = (cents: number) => cents / 100;
const load = (c: Case, i: number): Entry => importRows([["Entry Number", "Entry Date", "Importer Number", "Entry Type", "Line Number", "HTS Number", "Duty Amount", "Country of Origin", "Liquidation Status", "Liquidation Date"],
  ...c.rows.map(([hts, duty, line = 1, origin = "CN"]) => [`8SP${String(i + 1).padStart(8, "0")}`, c.entered, c.importer ?? "12-3456789", c.type ?? "01", String(line), hts, String(duty), origin, c.status, c.liquidated ?? ""])],
  // The last case's report was run before its scheduled date.
  { asOf: c.status.startsWith("Set") ? "2026-12-10" : TODAY }).entries[0];

/** The spreadsheet way: add up the rows that start 9903.01 or 9903.02 and call it claimable. */
const simple = (e: Entry) => d(e.rows.filter((r) => authority(r.hts, rules) === "emergency").reduce((n, r) => n + r.duty, 0));
/** A careful spreadsheet: the same, but only for entries still open or liquidated in the last 80 days. */
const careful = (e: Entry) => (e.liquidation === "liquidated" && (!e.liquidationDate || daysBetween(e.liquidationDate, TODAY) > 80) ? 0 : simple(e));

export function score() {
  const rows = cases.map((c, i) => {
    const e = load(c, i);
    const found = findingsFor(e, { today: TODAY, rules, profile: { importers: ["12-3456789"], corporation: true, bankReady: "yes", ownLawsuit: !!c.lawsuit, exported: {} }, facts: { openProtest: c.protest, onDrawback: c.drawback } });
    const now = d(found.filter((f) => f.route.startsWith("refund") && f.standing === "act").reduce((n, f) => n + f.amount, 0));
    const got = found.map((f) => `${f.route} ${f.standing} ${f.deadline ?? "-"} ${d(f.amount)}`);
    return { what: c.what, want: c.rest, got, full: JSON.stringify(got.toSorted()) === JSON.stringify(c.rest.toSorted()), now: now === c.now, simple: simple(e) === c.now, careful: careful(e) === c.now, over: simple(e) - c.now };
  });
  const n = (k: "full" | "now" | "simple" | "careful") => rows.filter((r) => r[k]).length;
  return { rows, of: rows.length, full: n("full"), now: n("now"), simple: n("simple"), careful: n("careful"), truth: cases.reduce((s, c) => s + c.now, 0), simpleSays: cases.reduce((s, c, i) => s + simple(load(c, i)), 0), carefulSays: cases.reduce((s, c, i) => s + careful(load(c, i)), 0) };
}
if (process.argv[1]?.endsWith("score.ts")) {
  const s = score();
  for (const r of s.rows) if (!r.full) console.log(`MISS ${r.what}\n  want ${r.want.join("; ")}\n  got  ${r.got.join("; ")}`);
  console.log(`Every item, date and amount right: ${s.full} of ${s.of}\n\nEmergency duty that can be filed for today, right to the cent:\n  Dutyback ${s.now} of ${s.of}\n  Spreadsheet, add up every row ${s.simple} of ${s.of}\n  Careful spreadsheet, open or within 80 days ${s.careful} of ${s.of}\n\nTrue total $${s.truth}. Spreadsheet says $${s.simpleSays}. Careful spreadsheet says $${s.carefulSays}.`);
}
