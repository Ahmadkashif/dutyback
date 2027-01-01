import { inFile } from "@/engine/packet";
import { openBook, type PackRow } from "@/product/book";
import { NewPack } from "@/product/input";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";
import { today } from "@/server/zone";

/** Freezes the chosen items as they are today, under the name of the person who checked them. */
export const POST = api(async ({ ws, body }) => {
  const { keys, title, approvedBy } = await body(NewPack);
  const book = openBook(ws), want = new Set(keys);
  const items = book.items.filter((i) => want.has(i.finding.key));
  if (items.length !== want.size) throw new Oops(409, "The list has changed since you opened it. Reload the page and pick again.");
  const done = items.filter((i) => ["filed", "paid", "closed"].includes(i.finding.standing));
  if (done.length) throw new Oops(400, "Some of these are already filed or closed. Leave them out.");
  const pack = ws.data.insert<PackRow>("pack", { title, approved_by: approvedBy, made_on: today(ws), items: JSON.stringify(items) });
  ws.record("pack.approved", title, undefined, { approvedBy, items: items.length, refundFile: items.filter(inFile).length });
  return { pack: { id: pack.id } };
});
