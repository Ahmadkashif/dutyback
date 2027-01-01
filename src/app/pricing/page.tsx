import type { Metadata } from "next";
import Link from "next/link";
import { product } from "@config";
import { ShareSum } from "@/client/share";
import { Site } from "@/product/shell";

export const metadata: Metadata = { title: "Pricing", description: `Flat monthly prices for small importers. No share of your refund. ${product.trialDays} days free, no card.` };
const fits: Record<string, string> = { importer: "For one importer with a broker or two.", busy: "For a firm with entries every day, or a bookkeeper with several clients' reports." };
export default function Page() {
  return (
    <Site wide>
      <div className="pricehead wrap"><h1>A flat price, not a share of your refund</h1><p className="lead">Move the three sliders to your own case. The red part is what you give away.</p></div>
      <div className="wrap"><ShareSum monthly={product.plans[0].monthly} /></div>
      <div className="tickets"><div className="wrap">
        <div className="stub free"><h2>{product.trialDays} days free</h2><p>Up to {product.trial.limits.entries} entries, and every paper to download. No card.</p><Link className="button primary" href="/sign-up">Start free</Link></div>
        {product.plans.map((p) => (
          <div className="stub" key={p.id}><h2>{p.name}</h2><p className="num price"><b>${p.monthly}</b> a month</p><p>{fits[p.id]}</p>
            <dl className="num"><div><dt>Entries</dt><dd>{p.limits.entries.toLocaleString("en-US")}</dd></div><div><dt>People</dt><dd>{p.limits.members}</dd></div><div><dt>Refund routes and papers</dt><dd>All</dd></div></dl></div>))}
      </div></div>
      <div className="wrap asides">
        <section><h2>When it is not worth it</h2><p>One entry of $2,000 at a 20 percent emergency tariff is $400 paid. If you paid less than a few hundred dollars in all, use the free trial, take your papers and stop there.</p></section>
        <section><h2>What you still pay others</h2><p>Your customs broker may charge to file. Ask for the price first, because the refund file already has the entry numbers in the layout customs asks for. A protest or a court case needs a lawyer or broker, at their price.</p></section>
        <section><h2>Stopping</h2><p>Stop any month from the workspace page. Your entries stay readable, and you can download everything.</p></section>
      </div>
    </Site>
  );
}
