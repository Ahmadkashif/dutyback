import { authority } from "../engine/classify.ts";
import { showEntry } from "../engine/format.ts";
import { type Imported, importRows, type Mapping, mergeEntry } from "../engine/import.ts";
import { readText, readXlsx } from "../engine/table.ts";
import { db } from "../server/db.ts";
import { Oops } from "../server/errors.ts";
import { assertRoom } from "../server/plans.ts";
import type { Scoped } from "../server/scoped.ts";
import type { Workspace } from "../server/workspace.ts";
import { askOwner, canDelete } from "./finished.ts";
import { type EntryRow, entryRows, fromEntry, type ReportRow, rules, toEntry } from "./book.ts";

const MAX_ROWS = 200_000;
export async function rowsOf(file: File | null, pasted: string): Promise<{ rows: string[][]; sheets: string[] }> {
  if (!file || !file.size) {
    if (!pasted.trim()) throw new Oops(400, "Choose a file, or paste the rows of your report.");
    return { rows: readText(pasted), sheets: [] };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let sheets: ReturnType<typeof readXlsx>;
    try { sheets = readXlsx(bytes); } catch (e) { throw new Oops(400, (e as Error).message); }
    // The sheet with the most rows is the data. Reports often have a cover sheet.
    const best = sheets.toSorted((a, b) => b.rows.length - a.rows.length)[0];
    if (!best?.rows.length) throw new Oops(400, "That Excel file has no rows in it.");
    if (best.rows.length > MAX_ROWS) throw new Oops(413, "That report has more than 200,000 rows. Split it by date and load each part.");
    return { rows: best.rows, sheets: sheets.map((s) => s.name) };
  }
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Oops(400, "That is an old Excel file (.xls). Save it as .xlsx or .csv and load it again.");
  if (bytes[0] === 0x25 && bytes[1] === 0x50) throw new Oops(400, "We can't read tariff lines from a PDF. Ask your broker for the ES-003 report as Excel or CSV, or add the entry by hand.");
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  const text = new TextDecoder(utf16 ? "utf-16le" : "utf-8").decode(bytes);
  const rows = readText(text.includes("\ufffd") ? new TextDecoder("windows-1252").decode(bytes) : text);
  if (rows.length > MAX_ROWS) throw new Oops(413, "That report has more than 200,000 rows. Split it by date and load each part.");
  return { rows, sheets: [] };
}
export function read(rows: string[][], opts: { asOf: string; mapping?: Mapping; headerAt?: number }): Imported {
  try { return importRows(rows, opts); } catch (e) { throw new Oops(400, (e as Error).message); }
}

export type Change = { added: number; updated: number; kept: number };
/** Adds the entries of a report, or updates the ones already here. What was there before is kept, so the load can be undone. */
export function store(ws: { id: string; data: Scoped; userName: string }, got: Imported, about: { name: string; asOf: string; fileId: string | null }): { report: ReportRow; change: Change } {
  const existing = new Map(entryRows(ws.data).map((r) => [r.number, r]));
  const fresh = got.entries.filter((e) => !existing.has(e.number));
  if (fresh.length) assertRoom(ws.id, "entries", { adding: fresh.length });
  const change: Change = { added: fresh.length, updated: 0, kept: 0 };
  const before: { added: string[]; changed: EntryRow[] } = { added: [], changed: [] };
  return db().transaction(() => {
    for (const e of got.entries) {
      const old = existing.get(e.number);
      if (!old) { before.added.push(ws.data.insert<EntryRow>("entry", fromEntry(e)).id); continue; }
      const { entry, kept } = mergeEntry(toEntry(old), e, (h) => authority(h, rules) === "emergency");
      before.changed.push(old); change.updated++; if (kept) change.kept++;
      ws.data.update("entry", old.id, fromEntry(entry));
    }
    const summary = { ...got.counted, notes: got.notes, problems: got.problems.slice(0, 200), ...change };
    return { change, report: ws.data.insert<ReportRow>("report", { name: about.name.slice(0, 200), file_id: about.fileId, as_of: about.asOf, summary: JSON.stringify(summary), before: JSON.stringify(before), by_name: ws.userName }) };
  })();
}

type Before = { added: string[]; changed: EntryRow[] };
const addedBy = (data: Scoped, report: ReportRow) => (JSON.parse(report.before) as Before).added.flatMap((id) => data.find<EntryRow>("entry", id) ?? []);
/** Why this person can't undo a report, or null when they can. */
export function undoRefused(ws: Pick<Workspace, "id" | "data" | "role">, report: ReportRow): string | null {
  const kept = addedBy(ws.data, report).find((e) => !canDelete(ws, e));
  return kept ? `Undo would delete entry ${showEntry(kept.number)}, which has an answer on record. ${askOwner(ws, "undo this report")}` : null;
}

/** Puts every entry back as it was before the newest report. */
export function undo(ws: Pick<Workspace, "id" | "data" | "role">, id: string): ReportRow {
  const { data } = ws;
  const report = data.get<ReportRow>("report", id, "That report");
  if (report.undone_at) throw new Oops(409, "This report was already undone.");
  const newer = data.list<ReportRow>("report", { desc: true }).find((r) => !r.undone_at);
  if (newer && newer.id !== id) throw new Oops(409, `Undo the newer report first: ${newer.name}.`);
  const refused = undoRefused(ws, report);
  if (refused) throw new Oops(403, refused, "owner_only");
  return db().transaction(() => {
    for (const e of addedBy(data, report)) data.remove("entry", e.id);
    // Whether customs ever answered is not part of the report, so Undo leaves that mark alone.
    for (const { id: entry, finished_at: _, ...row } of (JSON.parse(report.before) as Before).changed) if (data.find("entry", entry)) data.update("entry", entry, row);
    return data.update<ReportRow>("report", id, { undone_at: new Date().toISOString() });
  })();
}
