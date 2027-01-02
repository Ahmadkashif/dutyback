import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Do } from "@/client/account-forms";
import { capeFiles } from "@/engine/cape";
import { authority, authorityName, dots } from "@/engine/classify";
import { addDays, daysBetween } from "@/engine/dates";
import { longDay, money, shortDay, showEntry } from "@/engine/format";
import { importRows } from "@/engine/import";
import { buildLedger } from "@/engine/ledger";
import { publicDay, rules } from "@/product/book";
import { sampleRows } from "@/product/seed";
import { Site } from "@/product/shell";
import { SlipRow } from "@/product/view";

export const metadata: Metadata = { title: "How it works", description: "Follow one customs entry from the report to the refund: load the report, see the last day, check it, send the papers, track the money." };
/** Made for each visit, so that the day and every text that depends on it are never old. */
export const dynamic = "force-dynamic";
export default function Page() {
  const day = publicDay(), rows = sampleRows(day), number = rows[1][0];
  const { entries } = importRows(rows, { asOf: day }), entry = entries.find((e) => e.number === number)!;
  const { findings } = buildLedger({ entries: [entry], profile: { importers: ["12-3456789"], corporation: true, bankReady: "yes", ownLawsuit: false, exported: {} }, facts: {}, claims: [] }, day, rules);
  const f = findings[0], age = daysBetween(entry.liquidationDate!, day), mine = rows.filter((r) => r[0] === number), cols = [0, 5, 6, 13];
  const file = capeFiles([number], rules, "refund-file")[0].text.trim();
  return (
    <Site wide>
      <div className="wrap followhead"><h1>Follow one entry, from the report to the refund</h1>
        <p className="lead">This is entry {showEntry(number)}: wooden toy trains from China, brought in by a made-up shop. Customs liquidated it on {longDay(entry.liquidationDate)}. The red line is the {rules.capeDays} days it has for the quick refund.</p></div>
      <ol className="follow wrap">
        <li><div className="when num"><b>Day {age}</b><span>{shortDay(day)}</span></div>
          <div className="tell"><h2>You load your entry report</h2><p>It is called ES-003 in customs' ACE portal, and your broker can run it. Dutyback finds the columns, tells you about rows it can't read, and saves nothing until you say so. <Link href="/help#report">How to get the report</Link></p></div>
          <div className="show grid" role="region" aria-label="Rows of the report" tabIndex={0}><table className="num"><thead><tr>{cols.map((c) => <th key={c} scope="col">{rows[0][c].replace(" Number - Full", " number").replace("Line Tariff Duty Amount", "Duty")}</th>)}</tr></thead><tbody>{mine.map((r) => <tr key={r[5]}>{cols.map((c) => <td key={c}>{r[c]}</td>)}</tr>)}</tbody></table></div></li>
        <li><div className="when num"><b>Same day</b><span>a minute later</span></div>
          <div className="tell"><h2>It gets a last day</h2><p>The date is moved earlier when it falls on a weekend. The clock on the slip shows where the entry stands.</p></div>
          <div className="show"><ul className="slip plain tight"><SlipRow item={{ finding: { ...f, warnings: [] }, entry }} today={day} /></ul></div></li>
        <li><div className="when num"><b>Same day</b><span>you check it</span></div>
          <div className="tell"><h2>You see how the sum was made</h2><p>Each duty is sorted by the law it rests on. Change anything the report got wrong. Then a person on your side ticks the entry and puts their name to it.</p></div>
          <div className="show sum7501 num"><dl>{entry.rows.map((r) => { const a = authority(r.hts, rules); return <div key={r.hts} className={a === "emergency" ? "yes" : ""}><dt>{dots(r.hts)}<span>{a === "ordinary" ? "Ordinary duty, stays paid" : authorityName[a]}</span></dt><dd>{money(r.duty)}</dd></div>; })}<div className="total"><dt>Can come back</dt><dd>{money(f.amount)}</dd></div></dl></div></li>
        <li><div className="when num"><b>Day {age + 1}</b><span>{shortDay(addDays(day, 1))}</span></div>
          <div className="tell"><h2>Your broker gets the papers</h2><p>A letter with every entry on it, and the file for customs' refund tool. With your own ACE account you can load the file yourself. Dutyback files nothing.</p></div>
          <div className="show papers2"><Image src="/screens/letter.png" alt="The letter to the broker, with the entries to file, the tariff paid on each and the file-by date" width={1200} height={750} sizes="(max-width: 800px) 100vw, 640px" /><pre className="num" aria-label="The refund file">{file}</pre></div></li>
        <li className="after"><div className="when num"><b>{rules.payDays[0]} to {rules.payDays[1]} days</b><span>after customs accepts</span></div>
          <div className="tell"><h2>The money comes, or you know whom to ask</h2><p>Record what customs answers. Dutyback explains a rejection in plain words, tells you when a payment is late or short, and moves the dates when you load a newer report.</p></div>
          <div className="show paidslip num"><span className="stampmark">Paid</span><b>{money(f.amount + f.interest)}</b><span>{money(f.amount)} of tariff and about {money(f.interest)} of interest to today. Customs works out the final sum.</span></div></li>
      </ol>
      <div className="wrap row endrow"><Link className="button primary" href="/sign-up">Check your entries free</Link><Do path="/api/sample" then="/app">Try it with sample data</Do></div>
    </Site>
  );
}
