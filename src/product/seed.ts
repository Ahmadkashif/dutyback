import { addDays, addYears, type Day } from "../engine/dates.ts";
import { showEntry } from "../engine/format.ts";
import { importRows } from "../engine/import.ts";
import { inFile, type PackItem } from "../engine/packet.ts";
import { db } from "../server/db.ts";
import { saveFile } from "../server/files.ts";
import type { Scoped } from "../server/scoped.ts";
import { today } from "../server/zone.ts";
import { entryRows, openBook, saveProfile } from "./book.ts";
import { store } from "./reports.ts";

/** An entry whose closing customs extended, so that it can close after more than a year. */
const held = { held: true };
type Goods = [origin: string, what: string, value: number, duties: [string, number][]];
/** A made-up importer. Dates move with today, so the sample always shows every situation. */
export function sampleRows(day: Day): string[][] {
  const out = [["Entry Summary Number", "Entry Date", "Importer Number", "Entry Type Code", "Line Number", "HTS Number - Full", "Line Tariff Duty Amount", "Line Tariff Goods Value Amount", "HTS Rate", "Country of Origin Code", "Special Program Indicator", "Line Description", "Liquidation Status", "Liquidation Date"]];
  const ago = (n: number) => addDays(day, -n);
  let n = 4100;
  // Customs has a year to liquidate. After that an open entry would look wrong, so the sample shows it as just liquidated.
  const open = (entered: Day): [string, Day | ""] => (addDays(entered, 330) > day ? ["Unliquidated", ""] : ["Liquidated", ago(20)]);
  const entry = (entered: Day, status: string, liquidated: Day | "", lines: Goods[], { type = "01", importer = "12-3456789", filer = "8SP", held = false } = {}) => {
    // Customs has a year. Only the entries it extended close later, the others keep the last day of their year.
    const year = addYears(entered, 1), closed = liquidated && !held && liquidated > year ? year : liquidated;
    const number = `${filer}${String(++n).padStart(7, "0")}${(n * 7) % 10}`;
    lines.forEach(([origin, what, value, duties], i) => { for (const [hts, rate] of duties) out.push([number, entered, importer, type, String(i + 1), hts, ((value * rate) / 100).toFixed(2), String(value), `${rate}%`, origin, "", hts.startsWith("99") ? "" : what, status, closed]); });
    return number;
  };
  const cn = (goods: string, what: string, value: number, base: number, ...special: [string, number][]): Goods => ["CN", what, value, [...special, [goods, base]]];
  // Emergency tariffs on Chinese goods: 20 percent, and 10 percent for goods entered from November 10, 2025.
  const fent: [string, number] = ["9903.01.24", 20], fent10: [string, number] = ["9903.01.24", 10], recip: [string, number] = ["9903.01.25", 10], list3: [string, number] = ["9903.88.03", 25], list4: [string, number] = ["9903.88.15", 7.5];
  // New tariffs on goods entered from July 24, 2026.
  const newCn: [string, number] = ["9903.05.31", 12.5], newMx: [string, number] = ["9903.05.55", 10];
  // Liquidated 74 days ago: six days left on the quick route.
  entry("2025-12-12", "Liquidated", ago(74), [cn("9503.00.0073", "Wooden toy trains", 21450, 0, fent10, recip)], held);
  entry("2025-12-20", "Liquidated", ago(61), [cn("9503.00.0073", "Wooden puzzles", 14775, 0, fent10, recip), cn("4202.92.0807", "Insulated lunch bags", 4680, 7, fent10, recip, list3)], held);
  entry("2026-01-06", "Liquidated", ago(33), [cn("9405.21.6010", "Desk lamps", 12360, 6, fent10, recip, list3)], held);
  entry("2026-02-03", ...open("2026-02-03"), [cn("9503.00.0073", "Stacking blocks", 17550, 0, fent10, recip)]);
  entry("2026-02-11", "Extended", "", [["VN", "Children's chairs", 7600, [["9903.02.69", 20], ["9401.69.6001", 0]]]]);
  // Liquidated long ago: the court's December order.
  entry("2025-08-14", "Liquidated", ago(293), [cn("9503.00.0073", "Wooden toy trains", 14400, 0, fent, recip)]);
  entry("2025-09-09", "Liquidated", ago(251), [cn("6302.60.0020", "Towels", 5230, 9.1, fent, recip, list4)]);
  entry("2025-11-05", "Liquidated", ago(128), [cn("9503.00.0073", "Toy kitchens", 16900, 0, fent, recip)]);
  // Another way in: an exclusion, a late trade agreement claim, a sum that is off, the surcharge.
  // The exclusions cover goods entered through January 9, 2027, so this date is fixed. Customs closes it in October 2027, and a protest can still fix it for 180 days. After that the sample shows an entry that customs extended.
  const liners = "2026-12-15", closes = addDays(liners, 290), stands: [string, Day | ""] = closes > day ? ["Unliquidated", ""] : ["Liquidated", addDays(closes, 179) >= day ? closes : ago(20)];
  entry(liners, ...stands, [cn("9403.99.5005", "Crib liners", 6400, 0, newCn, list3)], held);
  entry(ago(150), "Unliquidated", "", [["MX", "Cotton T-shirts", 8800, [newMx, ["6109.10.0012", 16.5]]]]);
  const wrong = entry(ago(160), "Unliquidated", "", [cn("6302.60.0020", "Bath towels", 5000, 9.1, newCn, list4)]);
  for (const r of out) if (r[0] === wrong && r[5] === "9903.88.15") r[6] = "1250.00";
  entry("2026-04-09", "Liquidated", ago(12), [["VN", "Children's chairs", 9100, [["9903.03.01", 10], ["9401.69.6001", 0]]]], held);
  // Not yours to claim.
  entry("2026-01-19", ...open("2026-01-19"), [cn("9503.00.0073", "Sent by courier, courier is importer", 960, 0, fent10, recip)], { importer: "98-7654321", filer: "Q42" });
  // Already claimed.
  entry("2026-01-27", ...open("2026-01-27"), [cn("9503.00.0073", "Dolls' houses", 19200, 0, fent10, recip)], held);
  entry("2026-02-05", ...open("2026-02-05"), [cn("9503.00.0073", "Wooden cars", 7350, 0, fent10, recip)], held);
  return out;
}

const csv = (rows: string[][]) => `${rows.map((r) => r.map((c) => (/[",]/.test(c) ? `"${c}"` : c)).join(",")).join("\r\n")}\r\n`;
export const sampleCsv = (day: Day) => csv(sampleRows(day));

/** Customs must close an entry within a year, unless it extends it. These entries were closed after more than that. */
const wasExtended = (r: string[]) => r[12] === "Liquidated" && r[13] > addYears(r[1], 1);
export type OlderReport = { ago: number; name: string; rows: string[][] };
/**
 * The report loaded before the full one. It has the two claimed entries as they stood then: not liquidated.
 * As the sample gets older, the entries that customs held open were closed after their year. They are shown as extended here.
 */
export function olderReport(day: Day): OlderReport {
  const [head, ...rows] = sampleRows(day), claimed = [...new Set(rows.map((r) => r[0]))].slice(-2);
  const then = (r: string[]) => [...r.slice(0, 12), wasExtended(r) ? "Extended" : "Unliquidated", ""];
  const open = rows.filter((r) => claimed.includes(r[0]) || wasExtended(r));
  return { ago: 106, name: open.every((r) => claimed.includes(r[0])) ? "es003-first-two-entries.csv" : "es003-open-entries.csv", rows: [head, ...open.map(then)] };
}

/**
 * Fills a sample workspace. Used by "try it with sample data" and by `npm run seed`. Every name and number is made up.
 * The story: two entries were filed 104 days ago. One is paid, one is late. A new report came in two days ago, and the next pack is ready to send.
 */
export async function seedSample({ id, data }: { id: string; data: Scoped }) {
  const day = today({ id }), who = "Sample Owner", ago = (n: number) => addDays(day, -n), at = (n: number, time: string) => `${ago(n)}T${time}:00.000Z`;
  const ws = { id, data, userName: who }, profile = { importers: ["12-3456789"], corporation: true, bankReady: "unknown" as const, ownLawsuit: false, exported: {} };
  const said = (n: number, time: string, action: string, subject: string, after?: unknown) =>
    db().prepare("insert into audit (workspace_id, user_id, user_name, action, subject, before, after, at) values (?, null, ?, ?, ?, null, ?, ?)").run(id, who, action, subject, after === undefined ? null : JSON.stringify(after), at(n, time));
  const load = async (rows: string[][], n: number, name: string) => {
    const file = await saveFile(id, null, { name, bytes: new TextEncoder().encode(csv(rows)) });
    const { report, change } = store(ws, importRows(rows, { asOf: ago(n) }), { name, asOf: ago(n), fileId: file.id });
    data.update("report", report.id, { created_at: at(n, "14:05") });
    said(n, "14:05", "report.loaded", name, change);
  };
  /** Freezes what the ledger said on that day, as "Prepare papers" does. */
  const pack = (n: number, title: string, pick: (i: PackItem) => boolean) => {
    const items = openBook({ id, data }, ago(n)).items.filter((i) => inFile(i) && pick(i));
    data.insert("pack", { title, approved_by: who, made_on: ago(n), items: JSON.stringify(items), created_at: at(n, "14:40") });
    said(n, "14:40", "pack.approved", title, { approvedBy: who, items: items.length, refundFile: items.length });
  };

  const rows = sampleRows(day), numbers = [...new Set(rows.slice(1).map((r) => r[0]))], [late, paid] = numbers.slice(-2);
  const older = olderReport(day);
  await load(older.rows, older.ago, older.name);
  saveProfile(data, profile);
  pack(104, "First two refund claims", (i) => [late, paid].includes(i.entry.number));
  data.insert("claim", { entry: late, route: "refund", state: "accepted", claim_on: ago(104), reference: "SAMPLE-1", by_name: who });
  said(104, "15:10", "claim.accepted", showEntry(late));
  data.insert("claim", { entry: paid, route: "refund", state: "paid", claim_on: ago(20), reference: "SAMPLE-1", paid: 152_113, by_name: who });
  said(20, "16:30", "claim.paid", showEntry(paid));
  await load(rows, 2, "es003-all-entries.csv");
  const extended = new Set(rows.slice(1).filter(wasExtended).map((r) => r[0]));
  for (const e of entryRows(data)) if (extended.has(e.number)) data.update("entry", e.id, { note: "Customs extended this entry before it closed it." });
  pack(1, "Refund claims to send now", (i) => !!i.finding.actBy);
}
