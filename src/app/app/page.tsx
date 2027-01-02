import type { Metadata } from "next";
import Link from "next/link";
import { LedgerPicker } from "@/client/ledger";
import { WhoseNumber } from "@/client/whose-number";
import { count, dollars, longDay, money, showEntry } from "@/engine/format";
import { inFile } from "@/engine/packet";
import type { Finding } from "@/engine/types";
import { beforeClaims, openBook } from "@/product/book";
import { SlipRow } from "@/product/view";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "Ledger" };
const isOpen = (f: Finding) => !["filed", "paid", "closed"].includes(f.standing);
const views: Record<string, [string, (f: Finding) => boolean]> = {
  open: ["To do", (f) => isOpen(f) && f.standing !== "wait"], file: ["File now", (f) => f.standing === "act"], ask: ["Decide or check", (f) => ["decide", "check", "rejected"].includes(f.standing)],
  wait: ["Waiting", (f) => f.standing === "wait"], filed: ["Filed", (f) => ["filed", "late"].includes(f.standing)], done: ["Done", (f) => ["paid", "closed"].includes(f.standing)], all: ["Everything", () => true],
};
const PAGE = 50;

export default async function Page({ searchParams }: PageProps<"/app">) {
  const ws = await pageWorkspace();
  const book = openBook(ws);
  const q = await searchParams;
  const view = typeof q.show === "string" && q.show in views ? q.show : "open";
  const find = typeof q.find === "string" ? q.find.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  const list = book.items.filter((i) => views[view][1](i.finding) && (!find || i.entry.number.includes(find)));
  const pages = Math.max(1, Math.ceil(list.length / PAGE)), at = Math.min(Math.max(1, Number(q.page) || 1), pages);
  const shown = list.slice((at - 1) * PAGE, at * PAGE);
  const link = (x: Record<string, string | number>) => `/app?${new URLSearchParams({ show: view, ...(find ? { find } : {}), ...x } as Record<string, string>)}`;
  if (!book.entries.length) return (
    <>
      <h1>Add your customs entries</h1>
      <p className="lead">Load the entry report your broker or ACE portal can give you. Dutyback sorts every tariff on it, shows what can come back and gives you the last day to act.</p>
      <div className="row"><Link className="button primary" href="/app/import">Load a report</Link><Link className="button" href="/app/entries/new">Type in one entry</Link></div>
      <p>No report yet? <Link href="/help#report">How to get it</Link>, or <a href="/sample-report" download>download a made-up report</a> to try first.</p>
    </>
  );
  const t = book.totals, start = ws.sample ? beforeClaims(book) : null;
  const figures: [string, string, string?][] = [["To file now", dollars(t.fileNow), "first"], ["To decide or check", dollars(t.decide)], ["Waiting on the court", dollars(t.waiting)], ["Filed, not paid yet", dollars(t.filed)], ["Received", dollars(t.received)]];
  return (
    <>
      <h1>What you're owed</h1>
      <dl className="figures num">{figures.map(([name, n, c]) => <div key={name} className={c}><dt>{name}</dt><dd>{n}</dd></div>)}</dl>
      <p>{t.nextDate ? <>Your next date is <b>{longDay(t.nextDate)}</b>. </> : "No dates are running. "}These are emergency tariffs you paid on {count(t.entries, "entry", "entries")}, before about {dollars(t.interest)} of interest so far.{t.maybe > 0 && ` Apart from them, up to ${dollars(t.maybe)} in other duty is worth a check.`}</p>
      {book.ask && <WhoseNumber profile={book.profile} numbers={book.importers.map((i) => ({ number: i.number, entries: count(i.entries, "entry", "entries") }))} />}
      {start && <p>{`This sample has already claimed ${count(start.claimed, "entry", "entries")} for ${dollars(start.fileNow - t.fileNow)}. That is why it shows ${dollars(t.fileNow)} to file now, on ${count(start.left, "entry", "entries")}. A new account that loads the same report starts with ${dollars(start.fileNow)}, on ${count(start.left + start.claimed, "entry", "entries")}.`}</p>}
      {!book.profile.told && !book.ask && <div className="note warn"><p>Four short questions make this list more exact: your importer numbers, bank details, business type and any lawsuit.{book.importers.length === 1 && ` Until you answer, we take ${book.importers[0].number} as your importer number, because every entry with a number has it.`}</p><Link className="button" href="/app/details">Answer them</Link></div>}
      <div className="row">
        <nav className="tabs num" aria-label="Show">{Object.entries(views).map(([k, [name, test]]) => <Link key={k} href={`/app?show=${k}`} aria-current={k === view ? "page" : undefined}>{name} <span>{book.findings.filter(test).length}</span></Link>)}</nav>
      </div>
      <form action="/app" className="row" role="search" style={{ display: "flex", maxWidth: "none" }}><input type="hidden" name="show" value={view} /><label htmlFor="find" style={{ width: "auto" }}>Find an entry</label><input id="find" name="find" defaultValue={find} style={{ width: "13rem" }} /><button type="submit">Find</button>{find && <Link href={`/app?show=${view}`} style={{ width: "auto" }}>Show all</Link>}</form>
      {list.length === 0 ? <p>{find ? `No entry number with ${find} in this list.` : view === "open" ? "Nothing needs you right now. Load a new report every week or two, because entries liquidate." : "Nothing in this list."}</p> :
        <LedgerPicker key={`${view}${find}${at}`} today={book.today} me={ws.sample ? "" : ws.userName} picks={list.map(({ finding: f, entry }) => ({ key: f.key, amount: f.amount, kind: f.amountKind, label: showEntry(entry.number), file: inFile({ finding: f, entry }), open: isOpen(f) }))}>
          <ul className="slip">{shown.map((i) => <SlipRow key={i.finding.key} item={i} today={book.count} level={2} href={`/app/entries/${book.ids.get(i.entry.number)}`}
            pick={isOpen(i.finding) || i.finding.standing === "filed" ? <span className="pick"><input type="checkbox" data-key={i.finding.key} aria-label={`Tick ${showEntry(i.entry.number)}, ${i.finding.title}, ${money(i.finding.amount)}`} /></span> : <span className="pick" style={{ width: "1.85rem" }} />} />)}</ul>
        </LedgerPicker>}
      {pages > 1 && <nav className="row" aria-label="Pages">{at > 1 && <Link className="button" href={link({ page: at - 1 })}>Previous</Link>}<span>Page {at} of {pages}</span>{at < pages && <Link className="button" href={link({ page: at + 1 })}>Next</Link>}</nav>}
      <p className="row"><a className="button" href="/api/ledger?as=xlsx" download>Download as Excel</a><a className="button" href="/api/ledger?as=ics" download>Add the dates to your calendar</a></p>
    </>
  );
}
