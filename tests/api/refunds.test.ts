import { PDFDocument } from "pdf-lib";
import { strFromU8, unzipSync } from "fflate";
import { beforeEach, expect, test } from "vitest";
import { addDays } from "@/engine/dates";
import { readXlsx, writeXlsx } from "@/engine/table";
import { publicDay } from "@/product/book";
import { newEntry, nextNumber, report, reportForm } from "./entry";
import { Browser, type Person, signUp } from "./helpers";

let p: Person;
beforeEach(async () => { p = await signUp("Tide Toys"); });
const ledger = () => p.ok("GET", "/api/ledger");
const us = (d: string) => `${d.slice(5, 7)}/${d.slice(8)}/${d.slice(0, 4)}`;

test("a report goes in, is checked first, and comes out as a refund file and a letter", async () => {
  const [one, two, old] = [nextNumber(), nextNumber(), nextNumber()];
  const csv = report([`${one},02/10/2026,1,9903.01.24,"$2,000.00",Extended,`, `${two},01/05/2026,1,9903.02.20,500,Liquidated,${us(addDays(publicDay(), -30))}`, `${old},06/02/2025,1,9903.01.24,700,Liquidated,${us(addDays(publicDay(), -200))}`, `bad,06/02/2025,1,9903.01.24,1,Open,`]);
  const look = await p.ok("POST", "/api/reports", reportForm(csv, {}));
  expect(look.found).toMatchObject({ entries: 3, emergency: 320_000, counted: { rows: 4, used: 3, skipped: 1 } });
  expect(look.found.problems[0]).toMatchObject({ row: 5, field: "entry" });
  expect((await ledger()).findings).toEqual([]); // looking stores nothing
  expect((await p.ok("POST", "/api/reports", reportForm(csv))).change).toEqual({ added: 3, updated: 0, kept: 0 });
  const { findings, totals } = await ledger();
  expect(totals).toMatchObject({ fileNow: 250_000, waiting: 70_000 });
  expect(findings[0]).toMatchObject({ entry: two, deadline: addDays(publicDay(), 50) });

  const { pack } = await p.ok("POST", "/api/packs", { keys: findings.map((f: any) => f.key), title: "January", approvedBy: "Pat Lee", checked: true });
  const text = await (await p.get(`/api/packs/${pack.id}?as=csv`)).text();
  expect(text).toBe(`Entry Number\r\n${[one, two].sort().join("\r\n")}\r\n`); // the old entry waits for the court, so it stays out
  const doc = await PDFDocument.load(await (await p.get(`/api/packs/${pack.id}?as=pdf`)).arrayBuffer());
  expect(doc.getPageCount()).toBeGreaterThan(0);
  const [owed] = readXlsx(new Uint8Array(await (await p.get(`/api/packs/${pack.id}?as=xlsx`)).arrayBuffer()));
  expect(owed.rows).toHaveLength(4);

  // A pack keeps what was approved, even when an entry changes later.
  await p.ok("PATCH", `/api/entries/${(await p.ok("GET", "/api/entries")).entries.find((e: any) => e.number === one).id}`, { openProtest: true });
  expect(await (await p.get(`/api/packs/${pack.id}?as=csv`)).text()).toBe(text);
});
test("nobody approves by accident", async () => {
  await p.ok("POST", "/api/entries", newEntry());
  const key = (await ledger()).findings[0].key;
  expect((await p.post("/api/packs", { keys: [key], title: "A", approvedBy: "Pat Lee", checked: false })).status).toBe(400);
  expect((await p.post("/api/packs", { keys: [key], title: "A", approvedBy: "", checked: true })).status).toBe(400);
  expect((await p.post("/api/packs", { keys: ["nope"], title: "A", approvedBy: "Pat Lee", checked: true })).status).toBe(409);
});
test("a newer report updates entries, keeps the tariff customs took off, and can be undone", async () => {
  const n = nextNumber();
  await p.ok("POST", "/api/reports", reportForm(report([`${n},02/10/2026,1,9903.01.24,2000,Extended,`])));
  const second = await p.ok("POST", "/api/reports", reportForm(report([`${n},02/10/2026,1,9503.00.0073,0,Liquidated,${us(addDays(publicDay(), -3))}`, `${nextNumber()},02/10/2026,1,9903.01.24,5,Extended,`])));
  expect(second.change).toEqual({ added: 1, updated: 1, kept: 1 });
  expect((await ledger()).findings.find((f: any) => f.entry === n)).toMatchObject({ amount: 200_000, deadline: addDays(publicDay(), 77) });
  await p.ok("DELETE", `/api/reports/${second.report.id}`);
  const after = await p.ok("GET", "/api/entries");
  expect(after.entries).toHaveLength(1);
  expect(after.entries[0].liquidation).toBe("extended");
  expect((await p.call("DELETE", `/api/reports/${second.report.id}`)).status).toBe(409);
});
test("columns can be put right by hand", async () => {
  const csv = `Ref,When,Code,Paid\n${nextNumber()},2026-02-10,9903.01.24,10\n`;
  const look = await p.ok("POST", "/api/reports", reportForm(csv, {}));
  expect(look.problem).toMatch(/could not find/);
  const ok = await p.ok("POST", "/api/reports", reportForm(csv, { mapping: JSON.stringify({ entry: 0, entryDate: 1, hts: 2, duty: 3 }) }));
  expect(ok.found.emergency).toBe(1000);
});
test("reads Excel and pasted rows, and explains files it can't read", async () => {
  const f = new FormData();
  f.set("file", new File([writeXlsx([{ name: "Cover", rows: [["Report"]] }, { name: "Data", rows: [["Entry Number", "Entry Date", "HTS", "Duty"], [nextNumber(), "2026-02-10", "9903.01.24", 12.5]] }])], "r.xlsx"));
  f.set("save", "1");
  await p.ok("POST", "/api/reports", f);
  const t = new FormData(); t.set("text", `Entry Number\tEntry Date\tHTS\tDuty\n${nextNumber()}\t2/10/2026\t9903.01.24\t99`); t.set("save", "1");
  await p.ok("POST", "/api/reports", t);
  expect((await p.ok("GET", "/api/entries")).entries).toHaveLength(2);
  const pdf = new FormData(); pdf.set("file", new File(["%PDF-1.4"], "a.pdf"));
  const res = await p.post("/api/reports", pdf);
  expect([res.status, (await res.json()).error]).toEqual([400, expect.stringContaining("ES-003")]);
  expect((await p.post("/api/reports", new FormData())).status).toBe(400);
  expect((await p.post("/api/reports", reportForm(report(), { asOf: "2999-01-01" }))).status).toBe(400);
});
test("claims move an item along, and mistakes can be taken back", async () => {
  await p.ok("POST", "/api/entries", newEntry());
  const key = (await ledger()).findings[0].key, say = (state: string, more = {}) => p.post("/api/claims", { keys: [key], state, on: addDays(publicDay(), -1), ...more });
  expect((await say("filed", { reference: "C1" })).status).toBe(200);
  expect((await ledger()).totals).toMatchObject({ fileNow: 0, filed: 200_000 });
  expect((await say("rejected", { reason: "PROTEST ON ENTRY" })).status).toBe(200);
  expect((await ledger()).findings[0]).toMatchObject({ standing: "rejected" });
  expect((await say("paid")).status).toBe(400);
  expect((await say("paid", { paid: 210_000 })).status).toBe(200);
  expect((await ledger()).totals.received).toBe(210_000);
  expect((await p.post("/api/claims", { keys: [key], state: "filed", on: "2999-01-01" })).status).toBe(400);
  expect((await p.post("/api/packs", { keys: [key], title: "A", approvedBy: "Pat Lee", checked: true })).status).toBe(400);
});
test("your details change what you can claim", async () => {
  await p.ok("POST", "/api/entries", newEntry({ importer: "98-7654321" }));
  await p.ok("PUT", "/api/profile", { importers: ["12-3456789"], corporation: true, bankReady: "yes", ownLawsuit: false, exported: { "9503000073": 40 } });
  expect((await ledger()).findings[0]).toMatchObject({ route: "refund-check", title: "Another company is the importer of record" });
  expect((await p.call("PUT", "/api/profile", { importers: [], corporation: true, bankReady: "maybe", ownLawsuit: false, exported: {} })).status).toBe(400);
});
test("the same entry can't be added twice, and deleting it takes its claims", async () => {
  const e = newEntry(), { entry } = await p.ok("POST", "/api/entries", e);
  expect((await p.post("/api/entries", e)).status).toBe(409);
  await p.ok("POST", "/api/claims", { keys: [(await ledger()).findings[0].key], state: "filed", on: publicDay() });
  await p.ok("DELETE", `/api/entries/${entry.id}`);
  const zip = unzipSync(new Uint8Array(await (await p.get("/api/workspace/export")).arrayBuffer()));
  expect(JSON.parse(strFromU8(zip["claim.json"]))).toEqual([]);
});
test("the calendar has the dates", async () => {
  await p.ok("POST", "/api/entries", newEntry({ liquidation: "liquidated", liquidationDate: addDays(publicDay(), -10) }));
  const ics = await (await p.get("/api/ledger?as=ics")).text();
  expect(ics).toMatch(/BEGIN:VEVENT\r\n/);
  expect(ics).toContain(`DTSTART;VALUE=DATE:${(await ledger()).findings[0].actBy.replaceAll("-", "")}`);
});
test("the sample shows every kind of item", async () => {
  const s = new Browser();
  await s.ok("POST", "/api/sample");
  const { findings, totals } = await s.ok("GET", "/api/ledger");
  expect(new Set(findings.map((f: any) => f.standing))).toEqual(new Set(["act", "decide", "check", "wait", "late", "paid"]));
  expect(new Set(findings.map((f: any) => f.route))).toEqual(new Set(["refund-now", "refund-old", "refund-check", "surcharge", "exclusion", "agreement", "correct"]));
  expect(totals.paidDuty.emergency).toBe(totals.fileNow + totals.decide + totals.waiting + totals.filed + 147_000);
});
