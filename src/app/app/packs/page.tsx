import type { Metadata } from "next";
import Link from "next/link";
import { Do } from "@/client/account-forms";
import { RecordForm } from "@/client/ledger";
import { count, longDay, money } from "@/engine/format";
import { filerOf, inFile, type PackItem, totalOf } from "@/engine/packet";
import { canDelete } from "@/product/finished";
import { openBook, type PackRow } from "@/product/book";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Papers" };
export default async function Page() {
  const ws = await pageWorkspace();
  const packs = ws.data.list<PackRow>("pack", { desc: true, limit: 200 });
  const book = openBook(ws.data), live = new Map(book.findings.map((f) => [f.key, f]));
  return (
    <>
      <h1>Papers</h1>
      {packs.length === 0 && <><p className="lead">Tick entries in your ledger and choose "Prepare papers". You get the refund file, a letter to your broker and a spreadsheet, and they stay here.</p><div className="row"><Link className="button primary" href="/app">Go to the ledger</Link></div></>}
      {packs.map((p) => {
        const items = JSON.parse(p.items) as PackItem[], file = items.filter(inFile), other = items.length - file.length;
        const filers = [...new Set(file.map((i) => filerOf(i.entry.number)))], to = (as: string) => `/api/packs/${p.id}?as=${as}`;
        const refunds = file.filter((i) => { const f = live.get(i.finding.key); return f && f.standing === "act"; });
        const moved = file.filter((i) => live.get(i.finding.key)?.standing !== "act" && !["filed", "late", "paid", "rejected"].includes(live.get(i.finding.key)?.standing ?? "")).length;
        return (
          <section key={p.id} aria-labelledby={`p-${p.id}`}>
            <h2 id={`p-${p.id}`}>{p.title}</h2>
            <p>{file.length > 0 && `${count(file.length, "entry", "entries")} in the refund file, ${money(totalOf(file, "paid"))} of emergency tariffs. `}{other > 0 && `${count(other, "other item")} in the letter. `}Checked by {p.approved_by} on {longDay(p.made_on)}.</p>
            {moved > 0 && <p className="note warn">{count(moved, "entry has", "entries have")} changed since this pack was made. Make a new pack before you file.</p>}
            <div className="row">
              <a className="button primary" href={to("pdf")} download>Letter to your broker (PDF)</a>
              {file.length > 0 && <a className="button" href={to("csv")} download>Refund file (CSV)</a>}
              <a className="button" href={to("xlsx")} download>Spreadsheet (Excel)</a>
            </div>
            {filers.length > 1 && <p>These entries were filed by {filers.length} brokers. Each can only file its own: {filers.map((f) => <span key={f}><a href={`${to("csv")}&filer=${f}`} download>file for {f}</a>{" "}</span>)}. The full file is for filing as importer.</p>}
            {file.length > 0 && <details><summary>How to file it</summary><ol><li>Send the letter and refund file to the broker that filed the entries. Or, if you have your own ACE account as importer, open the refund declaration (CAPE) there.</li><li>Load the CSV as it is. Opening and saving it in Excel can drop leading zeros.</li><li>Write down the claim number customs gives you, then record it here.</li></ol></details>}
            {refunds.length > 0 && <details><summary>Record what happened to the refund file</summary><RecordForm keys={refunds.map((i) => i.finding.key)} today={book.today} /></details>}
            {canDelete(ws, { finished_at: p.created_at }) && <div className="link danger"><Do path={`/api/packs/${p.id}`} method="DELETE" confirm={`Delete ${p.title}, with its letter, refund file and spreadsheet? Your entries stay.`}>Delete pack</Do></div>}
          </section>
        );
      })}
    </>
  );
}
