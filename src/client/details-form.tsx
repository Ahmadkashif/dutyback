"use client";
import { useState } from "react";
import type { Profile } from "@/engine/types";
import { Form } from "./form";
import { send } from "./send";

export function DetailsForm({ profile, goods, seen }: { profile: Profile; goods: { hts: string; shown: string; what: string }[]; seen: string[] }) {
  const [out, setOut] = useState<Record<string, string>>(Object.fromEntries(Object.entries(profile.exported).map(([k, v]) => [k, String(v)])));
  return (
    <Form button="Save details" action={async (v) => {
      const exported: Record<string, number> = {};
      for (const [k, s] of Object.entries(out)) { if (!s.trim() || s.trim() === "0") continue; const n = Number(s); if (!(n >= 0 && n <= 100)) throw new Error("Type each exported share as a number from 0 to 100."); exported[k] = n; }
      await send("/api/profile", { importers: v.importers.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean), corporation: v.corporation === "yes", bankReady: v.bankReady, ownLawsuit: v.ownLawsuit === "yes", exported }, "PUT");
      return "Saved. Your ledger is up to date.";
    }}>
      <p data-part="field"><label htmlFor="d-imp">Your importer numbers</label><textarea id="d-imp" name="importers" rows={3} defaultValue={profile.importers.join("\n")} aria-describedby="d-imp-h" /><small id="d-imp-h">One on each line. We use them to spot entries where a courier or supplier was the importer. {seen.length > 0 && `In your entries: ${seen.join(", ")}.`}</small></p>
      <p data-part="field"><label htmlFor="d-bank">Are your bank details set up with customs for electronic refunds (ACH)?</label><select id="d-bank" name="bankReady" defaultValue={profile.bankReady}><option value="unknown">I don't know</option><option value="yes">Yes</option><option value="no">No</option></select><small>You or your broker can look in the ACE portal. Without it, refunds are held.</small></p>
      <p data-part="field"><label htmlFor="d-corp">What is the business?</label><select id="d-corp" name="corporation" defaultValue={profile.corporation ? "yes" : "no"}><option value="yes">A corporation</option><option value="no">Something else, such as a sole owner or partnership</option></select><small>Customs pays different interest rates.</small></p>
      <p data-part="field"><label htmlFor="d-suit">Did you file your own lawsuit for tariff refunds?</label><select id="d-suit" name="ownLawsuit" defaultValue={profile.ownLawsuit ? "yes" : "no"}><option value="no">No</option><option value="yes">Yes</option></select><small>If you did, the December 2026 class order does not cover you.</small></p>
      {goods.length > 0 && <fieldset className="stack"><legend>Goods you exported or destroyed later</legend><p>Type the share, in percent. You may get duty back on it, called drawback.</p>
        {goods.map((g) => <p data-part="field" key={g.hts}><label htmlFor={`x-${g.hts}`}>{g.shown}{g.what && `, ${g.what}`}</label><input id={`x-${g.hts}`} inputMode="decimal" value={out[g.hts] ?? ""} placeholder="0" onChange={(e) => setOut({ ...out, [g.hts]: e.target.value })} /></p>)}</fieldset>}
    </Form>
  );
}
