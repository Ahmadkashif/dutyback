"use client";
import { type FormEvent, useRef, useState } from "react";
import { fields, needed, type Field as Col, type Mapping, wanted } from "@/engine/import";
import { count, money } from "@/engine/format";
import { send } from "./send";

type Found = { entries: number; counted: { rows: number; used: number; skipped: number; duty: number }; notes: string[]; problems: { row: number; field: Col; given: string; message: string }[]; moreProblems: number; missing: Col[]; emergency: number };
type Look = { columns: { titles: string[]; headerAt: number; mapping: Mapping; sample: string[][]; sheets: string[] }; found?: Found; problem?: string };

export function ImportReport({ today }: { today: string }) {
  const [look, setLook] = useState<Look | null>(null);
  const [done, setDone] = useState<{ added: number; updated: number; kept: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const answer = useRef<HTMLHeadingElement>(null);

  async function ask(mapping?: Mapping, save = false) {
    setBusy(true); setError("");
    try {
      const f = new FormData(form.current!);
      if (mapping) f.set("mapping", JSON.stringify(mapping));
      if (save) f.set("save", "1");
      const out = await send<Look & { change?: typeof done }>("/api/reports", f);
      if (save) setDone(out.change!); else setLook(out);
      setTimeout(() => answer.current?.focus(), 0);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); setLook(null); void ask(); };
  const change = (field: Col, value: string) => {
    const m: Mapping = { ...look!.columns.mapping };
    if (value === "") delete m[field]; else { for (const k of Object.keys(m) as Col[]) if (m[k] === +value) delete m[k]; m[field] = +value; }
    void ask(m);
  };
  if (done) return (
    <div className="note"><h2 ref={answer} tabIndex={-1}>Report loaded</h2>
      <p>{count(done.added, "new entry", "new entries")}, {done.updated.toLocaleString("en-US")} updated.{done.kept > 0 && ` Customs no longer lists the emergency tariff on ${count(done.kept, "entry", "entries")}. We kept what you paid, so you can check the refund.`}</p>
      <a className="button primary" href="/app">See what you're owed</a></div>
  );
  return (
    <>
      <form ref={form} onSubmit={submit} onChange={(e) => { if (["file", "text", "asOf"].includes((e.target as unknown as HTMLInputElement).name)) setLook(null); }}>
        <p data-part="field"><label htmlFor="im-file">Report file</label><input id="im-file" name="file" type="file" accept=".csv,.txt,.tsv,.xlsx" onChange={(e) => setName(e.target.files?.[0]?.name ?? "")} /><small>Excel (.xlsx) or CSV, up to 20 MB.</small></p>
        <details><summary>Or paste the rows</summary><p data-part="field"><label htmlFor="im-text">Rows, with the column titles on top</label><textarea id="im-text" name="text" rows={7} disabled={!!name} /></p>{name && <p>Remove the file above to paste rows instead.</p>}</details>
        <p data-part="field"><label htmlFor="im-day">Day the report was run</label><input id="im-day" name="asOf" type="date" max={today} defaultValue={today} required /><small>Entries can liquidate after it, so the day matters.</small></p>
        <p role="alert" data-part="error">{error}</p>
        {!look && <button type="submit" disabled={busy}>{busy ? "Reading" : "Read the report"}</button>}
      </form>
      {look && <section aria-labelledby="found" aria-busy={busy}>
        <h2 id="found" ref={answer} tabIndex={-1}>{look.found ? `We found ${count(look.found.entries, "entry", "entries")}` : "We need your help with the columns"}</h2>
        {look.problem && <p role="alert">{look.problem}</p>}
        {look.found && <>
          <p className="num">{look.found.counted.used.toLocaleString("en-US")} of {count(look.found.counted.rows, "row")} read, {money(look.found.counted.duty)} of duty in all. <b>{money(look.found.emergency)} of it is emergency tariffs.</b></p>
          {look.found.notes.length > 0 && <div className="note warn"><h3>Please note</h3><ul>{look.found.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
          {look.found.problems.length > 0 && <details open={look.found.problems.length < 6}><summary>{count(look.found.problems.length + look.found.moreProblems, "row")} to look at</summary>
            <div className="scroll" tabIndex={0} role="region" aria-label="Rows to look at"><table><thead><tr><th>Row</th><th>Column</th><th>In the report</th><th>Problem</th></tr></thead><tbody>{look.found.problems.map((p, i) => <tr key={i}><td>{p.row}</td><td>{fields[p.field]}</td><td>{p.given || "empty"}</td><td>{p.message}</td></tr>)}</tbody></table></div>
            {look.found.moreProblems > 0 && <p>And {look.found.moreProblems} more. Fix the report, or go on without those rows.</p>}</details>}
        </>}
        <details open={!look.found}><summary>Check which column is which</summary>
          <div className="grid2">{(Object.keys(fields) as Col[]).map((f) => (
            <p data-part="field" key={f}><label htmlFor={`col-${f}`}>{fields[f]}{needed.includes(f) ? " (needed)" : wanted.includes(f) ? " (for deadlines)" : ""}</label>
              <select id={`col-${f}`} disabled={busy} value={look.columns.mapping[f] ?? ""} onChange={(e) => change(f, e.target.value)}><option value="">Not in the report</option>{look.columns.titles.map((t, i) => <option key={i} value={i}>{t || `Column ${i + 1}`}{look.columns.sample[0]?.[i] ? `: ${look.columns.sample[0][i].slice(0, 24)}` : ""}</option>)}</select></p>
          ))}</div></details>
        {look.found && look.found.entries > 0 && <div className="row primary"><button type="button" disabled={busy} onClick={() => ask(look.columns.mapping, true)}>{`Add ${look.found.entries === 1 ? "this entry" : `these ${look.found.entries.toLocaleString("en-US")} entries`}`}</button></div>}
      </section>}
    </>
  );
}
