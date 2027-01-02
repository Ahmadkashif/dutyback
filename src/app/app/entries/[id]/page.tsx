import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Do } from "@/client/account-forms";
import { EntryForm } from "@/client/entry-form";
import { RecordForm } from "@/client/ledger";
import { authority, authorityName, dots, linesOf } from "@/engine/classify";
import { exclusionsFor, findingsFor, mustAsk, questionsOn } from "@/engine/findings";
import { count, longDay, money, showEntry } from "@/engine/format";
import { exclusions, fact } from "@/engine/rules";
import { type ClaimRow, type EntryRow, entryRows, readProfile, rules, toClaim, toEntry } from "@/product/book";
import { askOwner, canDelete } from "@/product/finished";
import { ActBy, Rail, Tag } from "@/product/view";
import { pageWorkspace } from "@/server/page";
import { today } from "@/server/zone";
import { countFrom } from "@/product/count-day";

export const metadata: Metadata = { title: "Entry" };
const said = { filed: "Filed", accepted: "Accepted by customs", rejected: "Rejected by customs", paid: "Paid", dismissed: "Closed by you" };

export default async function Page({ params, searchParams }: PageProps<"/app/entries/[id]">) {
  const ws = await pageWorkspace();
  const row = ws.data.find<EntryRow>("entry", (await params).id);
  if (!row) notFound();
  const { saved } = await searchParams;
  const e = toEntry(row), now = today(ws), strict = countFrom(ws);
  const facts = { openProtest: !!row.open_protest, onDrawback: !!row.on_drawback };
  const claims = ws.data.list<ClaimRow>("claim", { where: { entry: e.number } });
  const profile = readProfile(ws.data), askImporter = !profile.importers.length && mustAsk(entryRows(ws.data), profile);
  const ctx = { today: strict, here: now, rules, profile, askImporter, facts, claims: claims.map(toClaim) };
  const findings = findingsFor(e, ctx), questions = questionsOn(e, findings, ctx);
  const lines = linesOf(e);
  return (
    <>
      <h1 className="num">Entry {showEntry(e.number)}</h1>
      {saved && <p role="status" data-part="note">Saved.</p>}
      <p>Entered {longDay(e.entryDate)}. {e.liquidation === "liquidated" ? `Liquidated ${longDay(e.liquidationDate)}.` : `${{ open: "Not liquidated yet", extended: "Liquidation extended", suspended: "Liquidation suspended", unknown: "Liquidation not known" }[e.liquidation]}, as of ${longDay(e.asOf)}.`}</p>
      <div style={{ maxWidth: "24rem" }}><Rail e={e} today={strict} /></div>

      {askImporter && e.importer && findings.length === 0 && <div className="note warn"><h2>Whose entry is this?</h2><p>The importer on it is {e.importer}. Say whether that is you <a href="/app">on your ledger</a>, and we look for what can come back.</p></div>}
      {!(askImporter && e.importer) && findings.length + questions.length === 0 && <div className="note"><h2>Nothing to claim here</h2><p>No emergency tariff was paid on this entry, and we found no other route. If that looks wrong, check the tariff lines below.</p></div>}
      {questions.length > 0 && <div className="note"><h2>Ask your broker</h2>{questions.map((q) => <p key={q}>{q}</p>)}</div>}
      {findings.map((f) => {
        const line = lines.find((l) => l.line === f.lines[0]);
        const wording = f.route === "exclusion" && line?.goods && e.entryDate ? [...new Map(line.rows.flatMap((r) => exclusionsFor(line.goods!.hts, r.hts, e.entryDate!)).map((x) => [x.id, x])).values()] : [];
        return (
          <article className="finding" key={f.key} aria-label={f.title}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "start" }}><ActBy f={f} today={strict} /><div className="sum num"><b>{f.amountKind === "upto" && <span>up to </span>}{money(f.amount)}</b>{f.interest > 0 && <span>plus about {money(f.interest)} interest</span>}</div></div>
            <h2 style={{ fontStretch: "100%", fontSize: "1.3rem", lineHeight: 1.25 }}>{f.title}</h2>
            <p>{f.next}</p>
            <div className="meta"><Tag of={f.standing} /><span>Who: {f.who}</span>{f.deadline && <span>Last day {longDay(f.deadline)}, {f.deadlineWhy}</span>}</div>
            {f.warnings.length > 0 && <ul>{f.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
            {wording.length > 0 && <div><h3>Official wording for {dots(line!.goods!.hts)}</h3><ul>{wording.map((x) => <li key={x.id}>{x.text}. <span className="quiet">Heading {x.heading}, entered {longDay(exclusions.headings[x.heading].from)} to {longDay(exclusions.headings[x.heading].through)}.</span></li>)}</ul><p>{exclusions.sources.map((s) => <span key={s.url}><a href={s.url}>{s.title}</a>. </span>)}</p></div>}
            <details><summary>Rules behind this</summary><ul>{f.rules.map((id) => { const r = fact(id); return <li key={id}>{r.text} <a href={r.source.url}>{r.source.title}</a>, checked {longDay(r.checked)}.{r.kind === "second-hand" && <b> Second-hand: ask your broker to confirm.</b>}</li>; })}</ul></details>
            {f.standing !== "paid" && <details><summary>Record what happened</summary><RecordForm keys={[f.key]} today={now} amount={f.amountKind === "paid" ? f.amount : undefined} /></details>}
          </article>
        );
      })}

      {claims.length > 0 && <section aria-labelledby="cl"><h2 id="cl">What happened so far</h2><ul className="plainlist">{claims.map((c) => <li key={c.id}><span><b>{said[c.state]}</b> on {longDay(c.claim_on)}{c.paid !== null && `, ${money(c.paid)}`}{c.reference && `, claim ${c.reference}`}{c.reason && `, ${c.reason}`}. Recorded by {c.by_name}.</span><span className="link"><Do path={`/api/claims/${c.id}`} method="DELETE" confirm="Take this record back?">Take back</Do></span></li>)}</ul></section>}

      <section aria-labelledby="du"><h2 id="du">Duty paid on this entry</h2>
        <div className="scroll" tabIndex={0} role="region" aria-label="Duty by tariff line"><table className="num duties"><thead><tr><th>Line</th><th>Tariff number</th><th>Law</th><th>Goods</th><th className="r">Duty paid</th></tr></thead><tbody>{e.rows.map((r, i) => <tr key={i}><td>{r.line}</td><td>{dots(r.hts)}<span className="under">{[authorityName[authority(r.hts, rules)], r.description, r.origin].filter(Boolean).join(", ")}</span></td><td>{authorityName[authority(r.hts, rules)]}</td><td>{[r.description, r.origin].filter(Boolean).join(", ")}</td><td className="r">{money(r.duty)}</td></tr>)}</tbody></table></div>
      </section>
      <section aria-labelledby="ed"><h2 id="ed">Correct this entry</h2><p>Change it here if the report was wrong. This does not change anything at customs.</p><EntryForm id={row.id} entry={e} facts={{ ...facts, note: row.note }} /></section>
      <section aria-labelledby="de"><h2 id="de">Delete this entry</h2>{canDelete(ws, row)
        ? <><p>Takes the entry and its records out of Dutyback.</p><div className="danger"><Do path={`/api/entries/${row.id}`} method="DELETE" confirm={`Delete entry ${showEntry(row.number)} and ${claims.length ? `its ${count(claims.length, "record")} of what happened` : "its duty lines"}?`} then="/app">Delete entry</Do></div></>
        : <p>This entry has an answer on record. {askOwner(ws)}</p>}</section>
    </>
  );
}
