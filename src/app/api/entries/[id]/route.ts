import { showEntry } from "@/engine/format";
import { type ClaimRow, type EntryRow, fromEntry, toEntry } from "@/product/book";
import { assertCanDelete } from "@/product/finished";
import { EntryChange } from "@/product/input";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { today } from "@/server/zone";

export const GET = api(({ ws, params }) => ({ entry: ws.data.get<EntryRow>("entry", params.id, "That entry") }));
export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<EntryRow>("entry", params.id, "That entry");
  const { openProtest, onDrawback, note, ...change } = await body(EntryChange);
  // A status typed in today is as fresh as a new report.
  const status = change.liquidation !== undefined || change.liquidationDate !== undefined ? { asOf: today(ws) } : {};
  const entry = ws.data.update<EntryRow>("entry", old.id, { ...fromEntry({ ...toEntry(old), ...change, ...status }), open_protest: openProtest ?? old.open_protest, on_drawback: onDrawback ?? old.on_drawback, note: note ?? old.note });
  const differs = Object.keys(entry).filter((k) => k !== "updated_at" && entry[k as keyof EntryRow] !== old[k as keyof EntryRow]) as (keyof EntryRow)[];
  if (differs.length) ws.record("entry.changed", showEntry(entry.number), Object.fromEntries(differs.map((k) => [k, old[k]])), Object.fromEntries(differs.map((k) => [k, entry[k]])));
  return { entry };
});
export const DELETE = api(({ ws, params }) => {
  const old = ws.data.get<EntryRow>("entry", params.id, "That entry");
  assertCanDelete(ws, old, `Entry ${showEntry(old.number)} has an answer on record.`);
  const entry = db().transaction(() => {
    const gone = ws.data.remove<EntryRow>("entry", params.id, "That entry");
    for (const c of ws.data.list<ClaimRow>("claim", { where: { entry: gone.number } })) ws.data.remove("claim", c.id);
    return gone;
  })();
  ws.record("entry.deleted", showEntry(entry.number), entry);
});
