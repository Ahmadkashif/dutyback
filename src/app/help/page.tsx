import type { Metadata } from "next";
import Link from "next/link";
import { longDay } from "@/engine/format";
import { rules } from "@/product/book";
import { Site } from "@/product/shell";

export const metadata: Metadata = { title: "Help", description: "How to get your ES-003 entry report from ACE or your broker, what liquidation means, and what to do when customs rejects an entry." };
export default function Page() {
  return (
    <Site text>
      <h1>Help</h1>
      <h2 id="report">How do I get the entry report?</h2>
      <p>The easy way is to ask the broker who clears your goods. You can send this:</p>
      <blockquote className="note" style={{ margin: 0, maxWidth: "46rem" }}><p>Please send us the ACE report ES-003, Entry Summary Line Tariff Details, for all our entries from February 1, 2025 up to today, as Excel or CSV. Please add these fields: Importer Number, Entry Type, Country of Origin, Liquidation Status and Liquidation Date.</p></blockquote>
      <p>Both parts of that time matter. Entries up to {longDay(rules.ieepaTo)} can have the emergency tariffs. Later entries can have other duty to check, such as the 2026 surcharge, a China tariff exclusion or a late trade agreement claim. If the report is too big to run at once, ask for it in parts and load them one after the other. An entry that is in two parts is counted once.</p>
      <p>If you have your own ACE portal account, open Reports, search for ES-003 and add the same fields. The liquidation fields are not in the report until you add them, and without them nobody can tell which entries can be claimed today. Menu names can change, so ask your broker if you can't find it.</p>
      <p>Want to look first? <a href="/sample-report" download>Download a made-up report</a> and load that.</p>
      <h2 id="liquidation">What is liquidation?</h2>
      <p>It is the day customs closes the books on an entry, often about ten months after the goods came in. Most deadlines count from it. For the first {rules.capeDays} days the quick refund route is open. For {rules.protestDays} days you can protest.</p>
      <h2>I used a courier such as UPS, FedEx or DHL. Can I claim?</h2>
      <p>Look at who the importer of record is on the entry. If it is the courier, only they can claim, and you have to ask them for your share. Type your own importer number under "Your details" and we mark those entries.</p>
      <h2>Is this the same as CAPE?</h2>
      <p>CAPE is the tool inside customs' ACE portal that takes refund claims. Dutyback prepares the file for it. We are not part of customs. Nobody has to pay anyone to use CAPE.</p>
      <h2 id="rejected">Customs rejected an entry. What now?</h2>
      <p>Tick the entry, choose "Record what happened", then "Customs rejected it" and pick what customs said. The ledger tells you the next step for that message.</p>
      <h2>A total looks too high or too low</h2>
      <p>Open the entry and look at the tariff lines. If the report was wrong, correct it there. If you loaded the wrong report, go to "Add entries" and choose Undo.</p>
      <h2>Someone called and offered to get my refund for a fee today</h2>
      <p>Be careful. Don't pay, or share a password, on a call you didn't start. Ask your own broker before you give anyone access to your ACE account or bank details.</p>
      <h2>Can other people in my business see this?</h2>
      <p>Yes. An owner can invite people from the Workspace page. Members can work on entries. Only owners can invite, pay or delete the workspace.</p>
      <h2>Why can&apos;t I delete this entry or pack?</h2>
      <p>Customs has answered on that entry, or the papers were approved, so only an owner can delete it. The Workspace page shows who the owners are. If you have just one, that owner can choose &quot;Make owner&quot; beside a second name there, so that work goes on while they are away.</p>
      <p>Something else? <Link href="/contact">Write to us</Link>.</p>
    </Site>
  );
}
