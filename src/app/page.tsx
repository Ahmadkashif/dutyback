import Image from "next/image";
import Link from "next/link";
import { Do } from "@/client/account-forms";
import { HarbourHero } from "@/client/harbour";
import { importRows } from "@/engine/import";
import { buildLedger } from "@/engine/ledger";
import { publicDay, rules } from "@/product/book";
import { harbour } from "@/product/harbour";
import { Pile } from "@/product/piles";
import { sampleRows } from "@/product/seed";
import { SiteFoot, SiteHead } from "@/product/shell";
import { SlipRow } from "@/product/view";

export const revalidate = 3600;
const form: { hts: string; law: string; back: string; stamp: string; tone?: string }[] = [
  { hts: "9903.01 and 9903.02", law: "Emergency tariffs, struck down", back: `Not liquidated, or liquidated in the last ${rules.capeDays} days: your broker can file today. You get the file customs asks for.`, stamp: "File now" },
  { hts: "The same, on old entries", law: "Emergency tariffs, liquidated long ago", back: "A court order of December 18, 2026 opens these to importers who never sued. Customs has until about March 2027 to be ready, and the government may appeal.", stamp: "Get ready" },
  { hts: "9903.88", law: "China tariffs", back: "178 exclusions are in force through January 9, 2027. We check your tariff numbers against all of them and show you the official wording.", stamp: "Check", tone: "ink" },
  { hts: "No trade agreement code", law: "Goods from Mexico, Canada, Korea and others", back: "The lower rate can often be claimed up to a year after import, when your supplier can prove the origin.", stamp: "Ask", tone: "ink" },
  { hts: "Goods you sent out again", law: "Drawback", back: "Up to 99 percent of some duties can come back for five years. We work out how much is worth asking about.", stamp: "Ask", tone: "ink" },
];

export default function Home() {
  const day = publicDay();
  const { entries } = importRows(sampleRows(day), { asOf: day });
  const { findings } = buildLedger({ entries, profile: { importers: ["12-3456789"], corporation: true, bankReady: "yes", ownLawsuit: false, exported: {} }, facts: {}, claims: [] }, day, rules);
  const pick = [findings.find((f) => f.route === "refund-now" && f.deadline), findings.find((f) => f.route === "refund-old"), findings.find((f) => f.route === "agreement"), findings.find((f) => f.route === "refund-now" && !f.deadline)].filter((f) => !!f).sort((a, b) => (a.actBy ?? "9").localeCompare(b.actBy ?? "9"));
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <SiteHead over />
      <main id="main" tabIndex={-1}>
        <HarbourHero at={harbour(day)}>
          <h1>Get your tariff money back before the date passes</h1>
          <p className="lead">Customs is refunding the emergency tariffs of 2025, but only if you ask. Load your entry report. Dutyback finds what you can claim, the last day for each entry, and makes the papers your broker files.</p>
          <div className="row"><Link className="button primary" href="/sign-up">Check your entries free</Link><Do path="/api/sample" then="/app">Try it with sample data</Do></div>
        </HarbourHero>

        <section className="deepsea"><div className="wrap">
          <h2>Every entry gets its last day, and what to do by then</h2>
          <ul className="slip plain">{pick.map((f) => <SlipRow key={f.key} item={{ finding: { ...f, warnings: [] }, entry: entries.find((e) => e.number === f.entry)! }} today={day} />)}</ul>
          <p className="cap">Made-up entries in the real ledger, worked out today.</p>
        </div></section>

        <section className="lookfor"><div className="wrap">
          <div className="intro"><h2>What to look for on your entry summary</h2><p>Five kinds of duty can come back, each by its own route. Dutyback checks every line for all of them.</p></div>
          <dl className="form7501">{form.map((r) => (
            <div key={r.hts}><dt><b>{r.hts}</b><span>{r.law}</span></dt><dd>{r.back}</dd><dd className={`stamp ${r.tone ?? ""}`}><span>{r.stamp}</span></dd></div>))}
          </dl>
        </div></section>

        <section className="piles"><div className="wrap">
          <h2>Refund firms start at $100,000. You can start at one box.</h2>
          <figure className="big"><Pile boxes={67} across={14} label="A pile of 67 containers, for $100,000 of tariffs" /><figcaption><b>$100,000</b>The least that two refund firms take on, by their own websites: <a href="https://tariffbureau.com/pricing">Tariff Bureau</a> and <a href="https://opscaleexchange.com/">Opscale Exchange</a>.</figcaption></figure>
          <figure><Pile boxes={4} across={4} label="Four containers, for $6,000 of tariffs" /><figcaption><b>$6,000</b>A shop that brought in $30,000 of toys at 20 percent. Dutyback costs a flat monthly price, and the whole refund is yours. <Link href="/pricing">See the prices</Link></figcaption></figure>
        </div></section>

        <section className="papers"><div className="wrap">
          <div className="sheet"><Image src="/screens/letter.png" alt="A letter to the broker, listing the entries to file, the tariff paid on each and the last day" width={1200} height={750} sizes="(max-width: 800px) 100vw, 720px" /></div>
          <div className="stack"><h2>Your broker gets papers, not a question</h2>
            <p>A letter that lists each entry, the tariff paid and the last day. The entry number file for customs' refund tool. A worksheet for any protest a lawyer should look at.</p>
            <p>One person on your side checks the list and puts their name to it. Then record what customs answers, and Dutyback tells you when a payment is late or short.</p>
            <p><Link href="/how-it-works">Follow one entry from report to refund</Link></p></div>
        </div></section>

        <section className="nots"><div className="wrap">
          <h2>What it will not do</h2>
          <div><h3>File for you</h3><p>By law that is for you or your customs broker. It is not legal advice, and when a choice needs a trade lawyer, it says so.</p></div>
          <div><h3>Guess</h3><p>Every date shows the rule behind it with a link to the source. <Link href="/method">Read the rules we use</Link></p></div>
          <div><h3>Mix sure money with maybe</h3><p>Duty you clearly paid and money that only might come back are never added together.</p></div>
        </div></section>
      </main>
      <SiteFoot />
    </>
  );
}
