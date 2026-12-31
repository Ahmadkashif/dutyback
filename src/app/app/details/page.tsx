import type { Metadata } from "next";
import { DetailsForm } from "@/client/details-form";
import { dots } from "@/engine/classify";
import { openBook } from "@/product/book";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Your details" };
export default async function Page() {
  const book = openBook((await pageWorkspace()).data);
  const goods = new Map<string, { what: string; duty: number }>();
  for (const e of book.entries) for (const r of e.rows) if (!r.hts.startsWith("99")) { const g = goods.get(r.hts); goods.set(r.hts, { what: g?.what || r.description || "", duty: (g?.duty ?? 0) + 1 }); }
  const list = [...goods].sort((a, b) => b[1].duty - a[1].duty).slice(0, 40).map(([hts, g]) => ({ hts, shown: dots(hts), what: g.what }));
  return <><h1>Your details</h1><p className="lead">These decide who may claim, whether a refund can be paid, and how much interest is due.</p><DetailsForm profile={book.profile} goods={list} seen={[...new Set(book.entries.map((e) => e.importer).filter((x): x is string => !!x))].slice(0, 6)} /></>;
}
