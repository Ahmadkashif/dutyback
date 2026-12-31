import { type Day, readDay } from "./dates.ts";
import type { Entry, Liquidation, TariffRow } from "./types.ts";

export const fields = {
  entry: "Entry number", hts: "Tariff number", duty: "Duty paid", entryDate: "Entry date", liquidationStatus: "Liquidation status", liquidationDate: "Liquidation date",
  importer: "Importer number", type: "Entry type", line: "Line number", value: "Goods value", rate: "Duty rate", origin: "Country of origin", claim: "Trade agreement code",
  description: "Goods description", paidDate: "Payment date", reconciliation: "Reconciliation flag",
} as const;
export type Field = keyof typeof fields;
export const needed: Field[] = ["entry", "hts", "duty", "entryDate"];
/** Without these the report can't show which entries can be claimed. */
export const wanted: Field[] = ["liquidationStatus", "liquidationDate"];

const key = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/#/g, "number").replace(/[^a-z0-9]/g, "");
const names: Record<Field, string[]> = {
  entry: ["Entry Summary Number", "Entry Number", "Entry No", "Entry #", "Entry Num", "Customs Entry Number", "Entry"],
  hts: ["HTS Number - Full", "HTS Number", "HTS Number Full", "Tariff Number", "Tariff No", "HTS Code", "HTS", "HTSUS", "HTSUS Number", "HTS #", "Tariff", "Harmonized Tariff Number", "Classification"],
  duty: ["Line Tariff Duty Amount", "Tariff Duty Amount", "Duty Amount", "Duty Paid", "Duty", "Estimated Duty", "Total Duty", "Line Duty Amount", "Duty Amt", "IEEPA Duty Paid"],
  entryDate: ["Entry Date", "Date of Entry", "Entry Summary Date", "Entry Dt", "Import Date", "Date of Importation"],
  liquidationStatus: ["Liquidation Status", "Liq Status", "Liquidation Status Description", "Entry Summary Liquidation Status"],
  liquidationDate: ["Liquidation Date", "Liquidation/Closure Date", "Liquidation Closure Date", "Liq Date", "Date of Liquidation", "Scheduled Liquidation Date", "Projected Liquidation Date"],
  importer: ["Importer Number", "Importer of Record Number", "IOR Number", "Importer of Record", "Importer No", "IOR", "Importer of Record No", "Importer ID"],
  type: ["Entry Type Code", "Entry Type", "Entry Summary Type", "Entry Summary Type Code", "Type"],
  line: ["Entry Summary Line Number", "Line Number", "Line No", "Line #", "Entry Line Number", "Line"],
  value: ["Line Tariff Goods Value Amount", "Goods Value Amount", "Entered Value", "Goods Value", "Line Goods Value", "Value", "Customs Value", "Line Value"],
  rate: ["Duty Rate", "Tariff Rate", "Ad Valorem Rate", "Rate", "HTS Rate", "Line Tariff Duty Rate"],
  origin: ["Country of Origin Code", "Country of Origin", "Origin", "COO", "Origin Country", "Country of Origin Code ISO"],
  claim: ["Special Program Indicator", "SPI", "SPI Code", "Primary SPI", "Special Program Claim Code", "Trade Agreement", "Primary Special Program Indicator Code"],
  description: ["Description", "Goods Description", "Product Description", "Commercial Description", "Item Description", "Line Description", "Item", "SKU", "Part Number"],
  paidDate: ["Payment Date", "Collection Date", "Duty Paid Date", "Date Paid", "Statement Paid Date", "Deposit Date"],
  reconciliation: ["Reconciliation Indicator", "Reconciliation Flag", "Recon Flag", "Recon", "Reconciliation"],
};
const lookup = Object.fromEntries(Object.entries(names).map(([f, list]) => [f, list.map(key)])) as Record<Field, string[]>;

export type Mapping = Partial<Record<Field, number>>;
/** Matches column titles by name, best name first. Case, spaces and punctuation don't matter. */
export function matchColumns(titles: string[]): Mapping {
  const have = titles.map(key);
  const out: Mapping = {};
  const used = new Set<number>();
  const pairs = (Object.keys(fields) as Field[]).flatMap((f) => lookup[f].map((n, rank) => ({ f, rank, i: have.indexOf(n) }))).filter((p) => p.i >= 0).sort((a, b) => a.rank - b.rank);
  for (const { f, i } of pairs) if (out[f] === undefined && !used.has(i)) { out[f] = i; used.add(i); }
  return out;
}
/** Reports can start with a title and the date range. The header is the row that names the most columns we know. */
export function findHeader(rows: string[][]): { at: number; mapping: Mapping } {
  let best = { at: 0, mapping: {} as Mapping };
  rows.slice(0, 40).forEach((r, at) => { const mapping = matchColumns(r); if (Object.keys(mapping).length > Object.keys(best.mapping).length) best = { at, mapping }; });
  return best;
}

/** $1,234.50 and (12.00) to cents. Null when it is not a number. */
export function readMoney(given: unknown): number | null {
  let s = String(given ?? "").trim();
  if (/^(free|n\/?a|-|none)$/i.test(s)) return 0;
  const minus = /^\(.*\)$/.test(s) || /^-|-$/.test(s);
  s = s.replace(/usd/i, "").replace(/[$,()\s-]/g, "");
  if (!/^(\d+\.?\d*|\.\d+)(e[+]?\d+)?$/i.test(s)) return null;
  return Math.round(Number(s) * 100 + 1e-6) * (minus ? -1 : 1);
}
export function readRate(given: unknown): number | null {
  const s = String(given ?? "").trim();
  if (/^free$/i.test(s)) return 0;
  const m = /^(\d+(?:\.\d+)?|\.\d+)\s*(%?)$/.exec(s);
  // A rate kept as a share in a spreadsheet, such as 0.25, reads as 25 percent.
  return m ? (m[2] || +m[1] > 1 ? +m[1] : +(+m[1] * 100).toFixed(4)) : null;
}
export function readHts(given: unknown): string | null {
  let s = String(given ?? "").trim();
  if (/^\d(\.\d+)?e\+\d+$/i.test(s)) return null; // a spreadsheet has thrown digits away
  s = s.replace(/[.\s-]/g, "");
  if (!/^\d{4,10}$/.test(s)) return null;
  return s.length === 9 || s.length === 7 ? `0${s}` : s; // chapters 1 to 9 lose their zero in spreadsheets
}
export type EntryNumber = { number: string; repaired: boolean } | { problem: string };
export function readEntryNumber(given: unknown): EntryNumber {
  const raw = String(given ?? "").trim().replace(/^'/, "").toUpperCase();
  if (/^\d(\.\d+)?E\+\d+$/.test(raw)) return { problem: "The spreadsheet turned it into a rounded number, so digits are lost" };
  const s = raw.replace(/\.0+$/, "").replace(/[^A-Z0-9]/g, "");
  if (/^[A-Z0-9]{3}\d{8}$/.test(s)) return { number: s, repaired: false };
  if (/^\d{9,10}$/.test(s)) return { number: s.padStart(11, "0"), repaired: true };
  return { problem: s ? `${raw} is not 11 characters` : "No entry number" };
}

export function readStatus(given: unknown, date: Day | null, asOf: Day, hasColumn: boolean): Liquidation {
  const s = String(given ?? "").toLowerCase();
  if (/suspen/.test(s)) return "suspended";
  if (/exten/.test(s)) return "extended";
  if (/unliq|not liq|un-liq|open|under review|pending|scheduled|set for|not yet/.test(s)) return "open";
  if (/liquidated|reliq|final|closed|^liq/.test(s)) return "liquidated";
  if (date) return date <= asOf ? "liquidated" : "open";
  return hasColumn ? "open" : "unknown";
}
const countries: Record<string, string> = { china: "CN", mexico: "MX", canada: "CA", korea: "KR", southkorea: "KR", korearepublicof: "KR", vietnam: "VN", india: "IN", taiwan: "TW", japan: "JP", germany: "DE", italy: "IT", thailand: "TH", brazil: "BR", colombia: "CO", chile: "CL", peru: "PE", panama: "PA", oman: "OM", guatemala: "GT", honduras: "HN", nicaragua: "NI", elsalvador: "SV", dominicanrepublic: "DO", costarica: "CR", indonesia: "ID", bangladesh: "BD", cambodia: "KH", pakistan: "PK", turkey: "TR", hongkong: "HK" };
const readOrigin = (v: unknown) => { const s = String(v ?? "").trim(); if (/^X[A-Z]$/i.test(s)) return "CA"; return /^[A-Za-z]{2}$/.test(s) ? s.toUpperCase() : countries[s.toLowerCase().replace(/[^a-z]/g, "")] ?? null; };

export type Problem = { row: number; field: Field; given: string; message: string };
export type Imported = {
  entries: Entry[];
  problems: Problem[];
  notes: string[];
  missing: Field[]; // useful columns the report does not have
  counted: { rows: number; used: number; skipped: number; duty: number };
};

/** Turns a customs report into entries. Nothing is dropped in silence: every row left out has a reason in `problems` or `notes`. */
export function importRows(rows: string[][], { asOf, mapping, headerAt }: { asOf: Day; mapping?: Mapping; headerAt?: number }): Imported {
  const found = findHeader(rows);
  const at = headerAt ?? found.at;
  const map = mapping ?? found.mapping;
  const lacking = needed.filter((f) => map[f] === undefined);
  if (lacking.length) throw new Error(`We could not find ${lacking.map((f) => `"${fields[f]}"`).join(", ")}. Pick the right column for it, or add it to the report and load it again.`);
  const get = (r: string[], f: Field) => (map[f] === undefined ? "" : (r[map[f]!] ?? "").trim());
  const has = (f: Field) => map[f] !== undefined;
  const entries = new Map<string, Entry>();
  const seen = new Map<string, Set<string>>();
  const problems: Problem[] = [];
  const counted = { rows: 0, used: 0, skipped: 0, duty: 0 };
  let last = "", repaired = 0, filled = 0, copies = 0, totals = 0, noLine = false, maybeCopies = 0;

  rows.slice(at + 1).forEach((r, i) => {
    const row = at + i + 2; // as a spreadsheet numbers it
    counted.rows++;
    const bad = (field: Field, message: string) => { problems.push({ row, field, given: get(r, field).slice(0, 60), message }); counted.skipped++; };
    const htsText = get(r, "hts");
    if (!htsText) {
      if (/total/i.test(r.join(" ")) || !get(r, "entry") || !get(r, "duty")) { totals++; counted.skipped++; return; }
      return bad("hts", "This row has duty but no tariff number");
    }
    let given = get(r, "entry");
    if (!given && last) { given = last; filled++; }
    const n = readEntryNumber(given);
    if ("problem" in n) return bad("entry", n.problem);
    last = given;
    const hts = readHts(htsText);
    if (!hts) return bad("hts", "This is not a tariff number we can read");
    const duty = readMoney(get(r, "duty") || "0");
    if (duty === null) return bad("duty", "This is not an amount we can read");
    let entry = entries.get(n.number);
    if (!entry) {
      if (n.repaired) repaired++;
      const entryDate = readDay(get(r, "entryDate"));
      if (!entryDate) problems.push({ row, field: "entryDate", given: get(r, "entryDate").slice(0, 60), message: "No entry date we can read. The entry is kept, but some deadlines can't be worked out" });
      const date = readDay(get(r, "liquidationDate"));
      if (!date && get(r, "liquidationDate")) problems.push({ row, field: "liquidationDate", given: get(r, "liquidationDate").slice(0, 60), message: "We can't read this date" });
      const type = get(r, "type").match(/\d{1,2}/)?.[0].padStart(2, "0") ?? null;
      const recon = get(r, "reconciliation");
      entry = {
        number: n.number, importer: get(r, "importer") || null, type, entryDate, paidDate: readDay(get(r, "paidDate")),
        liquidation: readStatus(get(r, "liquidationStatus"), date, asOf, has("liquidationStatus")), liquidationDate: date,
        reconciliation: has("reconciliation") ? /^(y|yes|true|1|flag)/i.test(recon) || /^00[1-9]|^0[1-9]$/.test(recon) : null, rows: [], asOf,
      };
      entries.set(n.number, entry);
      seen.set(n.number, new Set());
    }
    const lineText = get(r, "line");
    let line = +lineText.replace(/^0+(?=\d)/, "");
    if (!lineText || !Number.isInteger(line)) {
      noLine = true;
      // Without line numbers we go by order. Some reports list special tariffs before the goods, others after.
      const prev = entry.rows.at(-1);
      const goodsLast = entry.rows[0]?.hts.startsWith("99");
      const starts = !!prev && !prev.hts.startsWith("99") && goodsLast || !!prev && !goodsLast && !hts.startsWith("99");
      line = !prev ? 1 : prev.line + (starts ? 1 : 0);
    }
    const tariff: TariffRow = {
      line, hts, duty, value: has("value") ? readMoney(get(r, "value")) : null, rate: has("rate") ? readRate(get(r, "rate")) : null,
      origin: readOrigin(get(r, "origin")), claim: has("claim") ? get(r, "claim") : null, description: get(r, "description").slice(0, 200) || null,
    };
    const mark = JSON.stringify([lineText, hts, duty, tariff.value, tariff.description]);
    if (seen.get(n.number)!.has(mark)) {
      if (lineText) { copies++; counted.skipped++; return; }
      maybeCopies++;
    }
    seen.get(n.number)!.add(mark);
    entry.rows.push(tariff);
    counted.used++;
    counted.duty += duty;
  });

  const s = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const notes: string[] = [];
  if (repaired) notes.push(`${s(repaired, "entry number")} had lost leading zeros, which spreadsheets do. We put them back. Check them against your broker's papers.`);
  if (filled) notes.push(`${s(filled, "row")} had no entry number, so we used the one above.`);
  if (copies) notes.push(`${s(copies, "row")} appeared twice with the same line number. We counted them once.`);
  if (maybeCopies) notes.push(`${s(maybeCopies, "row")} look the same as another row on the entry. We kept them because the report has no line numbers. Add the line number to be sure.`);
  if (totals) notes.push(`${s(totals, "total or empty row")} left out.`);
  if (noLine) notes.push("The report has no line numbers, so we worked out the lines from the order of the rows.");
  if (!has("liquidationStatus") && !has("liquidationDate")) notes.push("The report has no liquidation status or date, so we can't tell which entries can be claimed now. Add both fields in ACE and load it again.");
  return { entries: [...entries.values()], problems, notes, missing: (Object.keys(fields) as Field[]).filter((f) => !has(f)), counted };
}

/**
 * Loads a newer report over an entry we already have. Customs takes the emergency tariff rows out of its report once a refund is accepted,
 * so we keep the record of what was paid.
 */
export function mergeEntry(old: Entry, now: Entry, isEmergency: (hts: string) => boolean): { entry: Entry; kept: number } {
  const entry = { ...now, importer: now.importer ?? old.importer, type: now.type ?? old.type, entryDate: now.entryDate ?? old.entryDate, paidDate: now.paidDate ?? old.paidDate, reconciliation: now.reconciliation ?? old.reconciliation };
  if (now.liquidation === "unknown") Object.assign(entry, { liquidation: old.liquidation, liquidationDate: old.liquidationDate, asOf: old.asOf });
  const paid = old.rows.filter((r) => isEmergency(r.hts) && r.duty > 0);
  if (!paid.length || now.rows.some((r) => isEmergency(r.hts) && r.duty > 0)) return { entry, kept: 0 };
  return { entry: { ...entry, rows: [...paid, ...now.rows.filter((r) => !isEmergency(r.hts))] }, kept: paid.reduce((n, r) => n + r.duty, 0) };
}
