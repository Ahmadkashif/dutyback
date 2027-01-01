import { money, showEntry } from "@/engine/format";
import { openBook } from "@/product/book";
import { NewClaims } from "@/product/input";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";
import { today } from "@/server/zone";

/** Records what happened to one or more items: filed, accepted, rejected, paid or closed. */
export const POST = api(async ({ ws, body }) => {
  const { keys, ...c } = await body(NewClaims);
  if (c.on > today(ws)) throw new Oops(400, "The date can't be later than today.");
  if (c.state === "paid" && keys.length > 1 && c.paid != null) throw new Oops(400, "Record the amount paid one entry at a time.");
  if (c.state === "paid" && keys.length === 1 && c.paid == null) throw new Oops(400, "Type the amount customs paid.");
  const have = new Map(openBook(ws).findings.map((f) => [f.key, f]));
  const unknown = keys.filter((k) => !have.has(k));
  if (unknown.length) throw new Oops(409, "The list has changed since you opened it. Reload the page and pick again.");
  db().transaction(() => {
    for (const k of new Set(keys)) {
      const f = have.get(k)!;
      ws.data.insert("claim", { entry: f.entry, route: k.slice(f.entry.length + 1), state: c.state, claim_on: c.on, reference: c.reference, reason: c.reason, paid: c.state === "paid" ? c.paid ?? f.amount : null, by_name: ws.userName });
    }
  })();
  const one = have.get(keys[0])!;
  ws.record(`claim.${c.state}`, keys.length === 1 ? showEntry(one.entry) : `${new Set(keys).size} items`, undefined, { ...c, paid: c.paid != null ? money(c.paid) : undefined, entries: [...new Set(keys)].slice(0, 200) });
  return { recorded: new Set(keys).size };
});
