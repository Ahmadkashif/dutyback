import { strToU8, zipSync } from "fflate";
import { capeFiles } from "@/engine/cape";
import { filerOf, inFile, ledgerXlsx, packetPdf, type PackItem } from "@/engine/packet";
import { assertCanDelete } from "@/product/finished";
import { type PackRow, readProfile, rules } from "@/product/book";
import { api, download } from "@/server/api";
import { Oops } from "@/server/errors";

const plain = (s: string) => s.normalize("NFKD").replace(/[^\w -]/g, "").trim().replace(/ +/g, "-").toLowerCase() || "pack";
export const GET = api(async ({ ws, req, params }) => {
  const row = ws.data.get<PackRow>("pack", params.id, "That pack");
  const items = JSON.parse(row.items) as PackItem[];
  const q = new URL(req.url).searchParams, stem = `${plain(row.title)}${ws.sample ? "-sample" : ""}`;
  switch (q.get("as")) {
    case "csv": {
      const filer = q.get("filer");
      const numbers = items.filter(inFile).map((i) => i.entry.number).filter((n) => !filer || filerOf(n) === filer);
      if (!numbers.length) throw new Oops(404, "This pack has no entries that can go in a refund file today.");
      const files = capeFiles(numbers, rules, `${stem}-refund-file${filer ? `-${filer}` : ""}`);
      return files.length === 1 ? download(files[0].text, files[0].name, "text/csv; charset=utf-8") : download(zipSync(Object.fromEntries(files.map((f) => [f.name, strToU8(f.text)]))), `${stem}-refund-files.zip`, "application/zip");
    }
    case "pdf": return download(await packetPdf({ title: row.title, importer: ws.name, importerNumbers: readProfile(ws.data).importers, approvedBy: row.approved_by, madeOn: row.made_on, items, sample: ws.sample }, rules), `${stem}-broker-letter.pdf`, "application/pdf");
    case "xlsx": return download(ledgerXlsx(items, [...new Map(items.map((i) => [i.entry.number, i.entry])).values()], rules), `${stem}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    default: return { pack: { ...row, items } };
  }
});
/** Papers are approved from the moment they are made. */
export const DELETE = api(({ ws, params }) => {
  const p = ws.data.get<PackRow>("pack", params.id, "That pack");
  assertCanDelete(ws, { finished_at: p.created_at }, `${p.title} was approved by ${p.approved_by}.`);
  ws.data.remove("pack", p.id);
  ws.record("pack.deleted", p.title);
});
