import type { Metadata } from "next";
import { longDay } from "@/engine/format";
import { exclusions, facts } from "@/engine/rules";
import { publicDay } from "@/product/book";
import { rulesExclusions } from "@/product/look-for";
import { Site } from "@/product/shell";

export const metadata: Metadata = { title: "The rules we use", description: "Every rule and deadline Dutyback uses, with its source, the day we checked it, and which ones still need your broker to confirm." };
const groups: [string, string[]][] = [
  ["Emergency tariffs: what was refunded and how", ["scotus", "ieepa_from", "ieepa_to", "ieepa_codes", "cape_days", "cape_who", "cape_ach", "cape_file", "cape_types_blocked", "cape_protest_block", "cape_drawback_block", "cape_locked", "cape_pay_days", "cape_offset"]],
  ["Old entries: the court order and what is not settled", ["class_order", "class_program_by", "class_ready_by", "class_open", "class_appeal", "class_outside", "sue_years", "sue_tolled"]],
  ["Fixing an entry", ["protest_days", "protest_contents", "psc_days", "psc_before_liq", "liq_cycle", "deemed_years"]],
  ["Other ways back", ["fta_years", "fta_countries", "drawback_years", "drawback_share", "s122_window", "s122_case"]],
  ["Forced-labor tariffs of 2026", ["forced_codes", "forced_from", "forced_usmca", "forced_cafta", "forced_drawback"]],
  ["Tariffs on certain goods and countries", facts.filter((f) => /^(s232|s203|s301)_/.test(f.id)).map((f) => f.id)],
  ["Interest", ["interest_law", "deposit_days", "interest_rates"]],
];
/** Built again every hour, so the words change when a day has passed. */
/** Made for each visit, so that the day and every text that depends on it are never old. */
export const dynamic = "force-dynamic";
export default function Page() {
  const by = new Map(facts.map((f) => [f.id, f]));
  return (
    <Site>
      <h1>The rules we use</h1>
      <p className="lead">Dutyback works from written rules, not from a language model's guess. Each one is here with its source. A rule we could only read second-hand is marked, so your broker can confirm it.</p>
      <section><h2>How an entry is sorted</h2>
        <p>First, each tariff number is matched to the law behind it. Numbers starting 9903.01 and 9903.02 are the emergency tariffs. Then the liquidation date decides the route. Then we look for blocks: an open protest, a drawback claim, a type of entry the refund tool refuses, or another company as importer.</p>
        <p>Duty you paid under the emergency tariffs is added up as owed. Exclusions, trade agreements, drawback and the 2026 surcharge depend on facts we can't see, so they are shown as "up to" and kept out of that total.</p></section>
      <section><h2>Which day we count from</h2>
        <p>The rules below count in days. We found none that says in which time zone the last day ends. So we use the stricter day: the later of today in your workspace and today in New York. The app may show a day too few, but never a day too many.</p>
        <p>The dates you put on letters, packs and claims go by your own day.</p></section>
      <section><h2>How we tested it</h2>
        <p>We wrote 42 made-up entries and worked out each answer by hand from the rules below. For each one we asked how much emergency duty can be filed for today.</p>
        <table><thead><tr><th scope="col">Way of sorting</th><th scope="col">Right to the cent</th><th scope="col">Total it says you can file for</th></tr></thead><tbody>
          <tr><th scope="row">Dutyback</th><td>42 of 42</td><td>$8,105, the true total</td></tr>
          <tr><th scope="row">A spreadsheet that adds up every emergency tariff row</th><td>27 of 42</td><td>$19,194</td></tr>
          <tr><th scope="row">The same spreadsheet, leaving out entries liquidated over 80 days ago</th><td>34 of 42</td><td>$10,174</td></tr></tbody></table>
        <p>We chose these cases, and many are awkward on purpose. So this tests that the rules are applied correctly. It is not a success rate at customs. Real entry data is private, and we have none.</p></section>
      {groups.map(([name, ids]) => (
        <section key={name}><h2>{name}</h2><dl className="routes">{ids.map((id) => { const f = by.get(id)!; return <div key={id}><dt>{f.label}</dt><dd>{f.text}<br /><span className="quiet">Source: <a href={f.source.url}>{f.source.title}</a>. Checked {longDay(f.checked)}.</span>{f.kind === "second-hand" && <><br /><b>Second-hand. Ask your broker to confirm.</b></>}</dd></div>; })}</dl></section>))}
      <section><h2>China tariff exclusions</h2><p>{rulesExclusions(publicDay())}</p><ul>{exclusions.sources.map((s) => <li key={s.url}><a href={s.url}>{s.title}</a></li>)}</ul></section>
    </Site>
  );
}
