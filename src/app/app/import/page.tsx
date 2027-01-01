import type { Metadata } from "next";
import Link from "next/link";
import { Do } from "@/client/account-forms";
import { ImportReport } from "@/client/import";
import { count, longDay } from "@/engine/format";
import { type ReportRow } from "@/product/book";
import { undoRefused } from "@/product/reports";
import { pageWorkspace } from "@/server/page";
import { today } from "@/server/zone";

export const metadata: Metadata = { title: "Add entries" };
export default async function Page() {
  const ws = await pageWorkspace();
  const reports = ws.data.list<ReportRow>("report", { desc: true, limit: 50 });
  const last = reports.find((r) => !r.undone_at), newest = last?.id, refused = last && undoRefused(ws, last);
  return (
    <>
      <h1>Add entries</h1>
      <p className="lead">Load the ACE report called ES-003, or your broker's list of entry lines. We show what we found before anything is saved.</p>
      <p><Link href="/help#report">How to get the report</Link>. <a href="/sample-report" download>Download a made-up one</a> to see the layout. <Link href="/app/entries/new">Type in one entry</Link> if you only have the paper.</p>
      <ImportReport today={today(ws)} />
      {reports.length > 0 && <section aria-labelledby="past"><h2 id="past">Reports you loaded</h2>
        <ul className="plainlist">{reports.map((r) => { const s = JSON.parse(r.summary) as { added: number; updated: number }; return (
          <li key={r.id}><span><b>{r.file_id ? <a href={`/api/files/${r.file_id}`}>{r.name}</a> : r.name}</b><br />Run {longDay(r.as_of)}, loaded by {r.by_name}. {count(s.added, "new entry", "new entries")}, {s.updated} updated.</span>
            {r.undone_at ? <span>Undone</span> : r.id === newest && (refused ? <span>{refused}</span> : <Do path={`/api/reports/${r.id}`} method="DELETE" confirm="Put every entry back as it was before this report? Changes you made to these entries since are lost too.">Undo</Do>)}</li>); })}</ul>
      </section>}
    </>
  );
}
