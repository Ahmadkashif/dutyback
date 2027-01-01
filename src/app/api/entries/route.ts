import { showEntry } from "@/engine/format";
import { entryRows, fromEntry, type EntryRow } from "@/product/book";
import { NewEntry } from "@/product/input";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";
import { assertRoom } from "@/server/plans";
import { today } from "@/server/zone";

export const GET = api(({ ws }) => ({ entries: entryRows(ws.data) }));
export const POST = api(async ({ ws, body }) => {
  const { openProtest, onDrawback, note, ...e } = await body(NewEntry);
  if (ws.data.list("entry", { where: { number: e.number } }).length) throw new Oops(409, `Entry ${showEntry(e.number)} is already here. Open it to change it.`);
  assertRoom(ws.id, "entries");
  const entry = ws.data.insert<EntryRow>("entry", { ...fromEntry({ ...e, reconciliation: null, asOf: today(ws) }), open_protest: openProtest, on_drawback: onDrawback, note });
  ws.record("entry.added", showEntry(entry.number));
  return { entry };
});
