"use client";
import { useState } from "react";
import type { Entry, TariffRow } from "@/engine/types";
import { Field, Form } from "./form";
import { toCents } from "./ledger";
import { send } from "./send";

type Row = { line: string; hts: string; duty: string; value: string; rate: string; origin: string; claim: string | null; description: string };
const show = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2));
const toRow = (r: TariffRow): Row => ({ line: String(r.line), hts: r.hts, duty: show(r.duty), value: show(r.value), rate: r.rate === null ? "" : String(r.rate), origin: r.origin ?? "", claim: r.claim, description: r.description ?? "" });
const empty = (line: string): Row => ({ line, hts: "", duty: "", value: "", rate: "", origin: "", claim: null, description: "" });

/** Adds an entry by hand, or corrects one. */
export function EntryForm({ id, entry, facts = { openProtest: false, onDrawback: false, note: "" } }: { id?: string; entry?: Entry; facts?: { openProtest: boolean; onDrawback: boolean; note: string } }) {
  const [rows, setRows] = useState<Row[]>(entry ? entry.rows.map(toRow) : [empty("1")]);
  const [status, setStatus] = useState<string>(entry?.liquidation ?? "open");
  const set = (i: number, k: keyof Row, v: string) => setRows(rows.map((r, x) => (x === i ? { ...r, [k]: v } : r)));
  return (
    <Form className="wide" button={id ? "Save changes" : "Add entry"} action={async (v) => {
      const lines = rows.map((r, i) => {
        const duty = toCents(r.duty || "0"), value = r.value ? toCents(r.value) : null, at = `Tariff line ${i + 1}`;
        if (duty === null) throw new Error(`${at}: type the duty in dollars, such as 1250.00.`);
        if (r.value && value === null) throw new Error(`${at}: type the goods value in dollars, such as 9000.`);
        if (r.rate && !/^\d+(\.\d+)?$/.test(r.rate)) throw new Error(`${at}: type the rate as a number, such as 7.5.`);
        if (r.hts.replace(/[.\s-]/g, "").length < 4) throw new Error(`${at}: type the tariff number.`);
        return { line: Number(r.line) || 1, hts: r.hts, duty, value, rate: r.rate ? Number(r.rate) : null, origin: r.origin, claim: r.claim, description: r.description };
      });
      const body = { importer: v.importer, type: v.type, entryDate: v.entryDate, paidDate: v.paidDate, liquidation: status, liquidationDate: v.liquidationDate ?? "", rows: lines, openProtest: v.openProtest === "on", onDrawback: v.onDrawback === "on", note: v.note };
      const out = id ? await send<{ entry: { id: string } }>(`/api/entries/${id}`, body, "PATCH") : await send<{ entry: { id: string } }>("/api/entries", { number: v.number, ...body });
      window.location.assign(`/app/entries/${out.entry.id}?saved=1`);
    }}>
      <div className="grid2">
        {!id && <Field label="Entry number" name="number" hint="11 characters, such as 8SP-0123456-7" maxLength={20} />}
        <Field label="Entry date" name="entryDate" type="date" defaultValue={entry?.entryDate ?? ""} />
        <Field label="Importer number (optional)" name="importer" required={false} defaultValue={entry?.importer ?? ""} maxLength={40} />
        <Field label="Entry type (optional)" name="type" required={false} defaultValue={entry?.type ?? "01"} maxLength={2} />
        <Field label="Day duty was paid (optional)" name="paidDate" type="date" required={false} defaultValue={entry?.paidDate ?? ""} />
        <p data-part="field"><label htmlFor="ef-status">Liquidation</label><select id="ef-status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="open">Not liquidated yet</option><option value="liquidated">Liquidated</option><option value="extended">Extended</option><option value="suspended">Suspended</option><option value="unknown">I don't know</option></select></p>
        {(status === "liquidated" || status === "open") && <Field label={status === "liquidated" ? "Liquidation date" : "Scheduled liquidation date (optional)"} name="liquidationDate" type="date" required={status === "liquidated"} defaultValue={entry?.liquidationDate ?? ""} />}
      </div>
      <fieldset><legend>What only you know</legend>
        <label className="check"><input type="checkbox" name="openProtest" defaultChecked={facts.openProtest} /> A protest on this entry is still open</label>
        <label className="check"><input type="checkbox" name="onDrawback" defaultChecked={facts.onDrawback} /> This entry is on a drawback claim</label>
      </fieldset>
      <div className="lines">
        <h3>Tariff lines</h3>
        <p className="quiet">One for each tariff number. Special tariffs start with 99 and share a line number with the goods they were charged on.</p>
        {rows.map((r, i) => (
          <fieldset key={i}><legend>Tariff line {i + 1}</legend>
            {([["line", "Entry line"], ["hts", "Tariff number"], ["duty", "Duty paid, $"], ["value", "Goods value, $"], ["rate", "Rate, %"], ["origin", "Origin"], ["description", "Goods"]] as const).map(([k, label]) => (
              <p data-part="field" key={k}><label htmlFor={`r${i}-${k}`}>{label}</label><input id={`r${i}-${k}`} value={r[k] ?? ""} inputMode={["duty", "value", "rate", "line"].includes(k) ? "decimal" : undefined} maxLength={k === "origin" ? 2 : k === "description" ? 200 : 20} onChange={(e) => set(i, k, e.target.value)} /></p>
            ))}
            {rows.length > 1 && <button type="button" onClick={() => setRows(rows.filter((_, x) => x !== i))} aria-label={`Remove tariff line ${i + 1}`}>Remove</button>}
          </fieldset>
        ))}
        <div><button type="button" onClick={() => setRows([...rows, empty(rows.at(-1)?.line ?? "1")])}>Add a tariff line</button></div>
      </div>
      <p data-part="field"><label htmlFor="ef-note">Note (optional)</label><textarea id="ef-note" name="note" rows={3} maxLength={2000} defaultValue={facts.note} /></p>
    </Form>
  );
}
