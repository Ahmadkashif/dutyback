"use client";
import { type ReactNode, useId, useState } from "react";
import { count, longDay, money } from "@/engine/format";
import { Field, Form } from "./form";
import { send } from "./send";

export type Pick = { key: string; amount: number; kind: "paid" | "upto"; label: string; file: boolean; open: boolean };
const reasons = ["Entry summary is in final liquidation status", "No IEEPA HTS on entry", "Protest on entry", "Entry on drawback", "Entry type not allowed", "Recon already filed", "Account mismatch", "Filer code not matching", "Unable to calculate duty", "HTS relationship mismatch or invalid HTS", "Wrong entry number"];

export function toCents(s: string): number | null {
  const t = s.replace(/[$,\s]/g, "");
  return /^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(t) ? Math.round(Number(t) * 100) : null;
}

/** Records customs' answer for one or more items. */
export function RecordForm({ keys, today, amount, done }: { keys: string[]; today: string; amount?: number; done?: () => void }) {
  const [state, setState] = useState("filed");
  const id = useId();
  return (
    <Form button="Save this" action={async (v) => {
      const paid = state === "paid" && keys.length === 1 ? toCents(v.paid) : undefined;
      if (paid === null) throw new Error("Type the amount in dollars, such as 1250.00.");
      await send("/api/claims", { keys, state, on: v.on, reference: v.reference || null, reason: state === "rejected" ? v.reason : state === "dismissed" ? v.why : null, paid });
      (done ?? (() => window.location.reload()))();
    }}>
      <p data-part="field"><label htmlFor={`${id}s`}>What happened</label>
        <select id={`${id}s`} value={state} onChange={(e) => setState(e.target.value)}>
          <option value="filed">It was filed</option><option value="accepted">Customs accepted it</option><option value="rejected">Customs rejected it</option><option value="paid">The money arrived</option><option value="dismissed">We are not claiming this</option>
        </select></p>
      <Field label="Date" name="on" type="date" max={today} defaultValue={today} />
      {state === "rejected" && <p data-part="field"><label htmlFor={`${id}r`}>What customs said</label><select id={`${id}r`} name="reason">{reasons.map((r) => <option key={r}>{r}</option>)}<option>Something else</option></select></p>}
      {state === "paid" && (keys.length === 1 ? <Field label="Amount received, in dollars" name="paid" inputMode="decimal" hint={amount ? `You paid ${money(amount)}. Interest comes on top.` : undefined} /> : <p>We will record the full duty for each entry. To record a different amount, open that entry.</p>)}
      {state === "dismissed" ? <Field label="Why (optional)" name="why" required={false} maxLength={300} /> : <Field label="Claim number (optional)" name="reference" required={false} maxLength={100} />}
    </Form>
  );
}

export function LedgerPicker({ picks, today, me, children }: { picks: Pick[]; today: string; me: string; children: ReactNode }) {
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [step, setStep] = useState<"" | "pack" | "record">("");
  const list = picks.filter((p) => chosen.has(p.key));
  const sum = (kind: Pick["kind"]) => list.reduce((n, p) => n + (p.kind === kind ? p.amount : 0), 0);
  const forFile = list.filter((p) => p.file).length;
  const set = (next: Set<string>) => { setChosen(next); if (!next.size) setStep(""); };
  // The checkboxes are part of the server's rows, so they are kept in step from here.
  const mark = (root: HTMLElement, keys: Set<string>) => root.querySelectorAll<HTMLInputElement>("input[data-key]").forEach((i) => { i.checked = keys.has(i.dataset.key!); });
  const all = picks.filter((p) => p.open);
  return (
    <div className="stack" onChange={(e) => {
      const i = e.target as unknown as HTMLInputElement;
      if (!i.dataset?.key) return;
      const next = new Set(chosen); if (i.checked) next.add(i.dataset.key); else next.delete(i.dataset.key); set(next);
    }}>
      {all.length > 0 && <div className="row">
        <button type="button" onClick={(e) => { const next = chosen.size === all.length ? new Set<string>() : new Set(all.map((p) => p.key)); mark(e.currentTarget.closest(".stack")!, next); set(next); }}>{chosen.size === all.length ? "Clear the ticks" : `Tick all ${all.length.toLocaleString("en-US")}`}</button>
        <span className="quiet">Tick the entries you want to claim, then prepare the papers.</span>
      </div>}
      {children}
      {chosen.size > 0 && <section className="tray" aria-label="Ticked entries">
        <div className="row">
          <p aria-live="polite" className="num"><b>{count(chosen.size, "item")} ticked</b>{sum("paid") > 0 && `, ${money(sum("paid"))} of tariffs paid`}{sum("upto") > 0 && `, up to ${money(sum("upto"))} to check`}</p>
          <button type="button" className="primary" aria-expanded={step === "pack"} onClick={() => setStep(step === "pack" ? "" : "pack")}>Prepare papers</button>
          <button type="button" aria-expanded={step === "record"} onClick={() => setStep(step === "record" ? "" : "record")}>Record what happened</button>
        </div>
        {step === "record" && <RecordForm keys={[...chosen]} today={today} amount={list.length === 1 ? list[0].amount : undefined} />}
        {step === "pack" && <Form button="Make the papers" action={async (v) => {
          if (v.checked !== "on") throw new Error("Tick the box to say you checked the list.");
          await send("/api/packs", { keys: [...chosen], title: v.title, approvedBy: v.approvedBy, checked: true });
          window.location.assign("/app/packs");
        }}>
          <p>{forFile > 0 ? `${count(forFile, "entry goes", "entries go")} in the refund file. ` : "None of these can go in a refund file today. "}{list.length > forFile && `${count(list.length - forFile, "other item goes", "other items go")} in the letter to your broker, as a question.`}</p>
          <Field label="Name for this pack" name="title" maxLength={120} defaultValue={`Refund claims, ${longDay(today)}`} />
          <Field label="Checked by" name="approvedBy" defaultValue={me} minLength={2} maxLength={100} hint="The person who decides to claim. Their name goes on the letter." />
          <label className="check"><input type="checkbox" name="checked" /> <span>I checked these entries against our records and want to claim them.</span></label>
        </Form>}
      </section>}
    </div>
  );
}
