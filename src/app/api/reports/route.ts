import { findHeader, type Mapping } from "@/engine/import";
import { isDay } from "@/engine/dates";
import { buildLedger } from "@/engine/ledger";
import { readProfile, rules } from "@/product/book";
import { mappingOf } from "@/product/input";
import { read, rowsOf, store } from "@/product/reports";
import { api, form } from "@/server/api";
import { Oops } from "@/server/errors";
import { saveFile } from "@/server/files";
import { today } from "@/server/zone";
import { countFrom } from "@/product/count-day";

/** Reads a report. Without save=1 it only shows what it found, so the person can put columns right first. */
export const POST = api(async ({ ws, req }) => {
  const f = await form(req);
  const file = f.get("file") instanceof File ? (f.get("file") as File) : null;
  const pasted = String(f.get("text") ?? "");
  const { rows, sheets } = await rowsOf(file, pasted);
  const asOf = String(f.get("asOf") || today(ws));
  if (!isDay(asOf) || asOf > today(ws)) throw new Oops(400, "The report date must be a real date, not later than today.");
  let given: Mapping | undefined;
  try { given = mappingOf(String(f.get("mapping") ?? "")); } catch { throw new Oops(400, "The column choices could not be read. Pick them again."); }
  const { at, mapping } = findHeader(rows);
  const columns = { titles: rows[at] ?? [], headerAt: at, mapping: given ?? mapping, sample: rows.slice(at + 1, at + 4), sheets };
  if (!f.get("save")) {
    try {
      const got = read(rows, { asOf, headerAt: at, mapping: columns.mapping });
      const { totals } = buildLedger({ entries: got.entries, profile: readProfile(ws.data), facts: {}, claims: [] }, countFrom(ws), rules, today(ws));
      return { columns, found: { entries: got.entries.length, counted: got.counted, notes: got.notes, problems: got.problems.slice(0, 50), moreProblems: Math.max(0, got.problems.length - 50), missing: got.missing, emergency: totals.paidDuty.emergency } };
    } catch (e) {
      if (e instanceof Oops) return { columns, problem: e.message };
      throw e;
    }
  }
  const got = read(rows, { asOf, headerAt: at, mapping: columns.mapping });
  if (!got.entries.length) throw new Oops(400, "We found no entries we could read in that report. Check the columns and try again.");
  const name = file?.size ? file.name : `Pasted rows, ${asOf}`;
  const saved = await saveFile(ws.id, ws.userId, file?.size ? file : { name: `pasted-${asOf}.csv`, bytes: new TextEncoder().encode(pasted) });
  const { report, change } = store(ws, got, { name, asOf, fileId: saved.id });
  ws.record("report.loaded", name, undefined, change);
  return { report: { id: report.id }, change };
});
