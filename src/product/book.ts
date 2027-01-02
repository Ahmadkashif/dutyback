import type { Day } from "../engine/dates.ts";
import { importersSeen, mustAsk } from "../engine/findings.ts";
import { buildLedger } from "../engine/ledger.ts";
import type { PackItem } from "../engine/packet.ts";
import { readRules } from "../engine/rules.ts";
import type { Claim, Entry, Finding, Liquidation, Profile } from "../engine/types.ts";
import type { Scoped } from "../server/scoped.ts";
import { DEFAULT_ZONE, today } from "../server/zone.ts";
import { countFrom } from "./count-day.ts";

export type EntryRow = {
  id: string; created_at: string; updated_at: string; number: string; importer: string | null; type: string | null; entry_date: string | null; paid_date: string | null; liquidation: Liquidation;
  liquidation_date: string | null; reconciliation: number | null; as_of: string; rows: string; open_protest: number; on_drawback: number; note: string; finished_at: string | null;
};
export type ClaimRow = { id: string; created_at: string; entry: string; route: string; state: Claim["state"]; claim_on: string; reference: string | null; reason: string | null; paid: number | null; by_name: string };
export type ReportRow = { id: string; created_at: string; name: string; file_id: string | null; as_of: string; summary: string; before: string; undone_at: string | null; by_name: string };
export type PackRow = { id: string; created_at: string; title: string; approved_by: string; made_on: string; items: string };
type ProfileRow = { id: string; importers: string; corporation: number; bank_ready: Profile["bankReady"]; own_lawsuit: number; exported: string };
const all = { limit: 1_000_000 };

/** The day for the made-up entries on our public pages, which belong to no workspace. Everything else uses `today(ws)`. */
export const publicDay = (): Day => new Intl.DateTimeFormat("en-CA", { timeZone: DEFAULT_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export const rules = readRules();

export const toEntry = (r: EntryRow): Entry => ({
  number: r.number, importer: r.importer, type: r.type, entryDate: r.entry_date, paidDate: r.paid_date, liquidation: r.liquidation, liquidationDate: r.liquidation_date,
  reconciliation: r.reconciliation === null ? null : !!r.reconciliation, rows: JSON.parse(r.rows), asOf: r.as_of,
});
export const fromEntry = (e: Entry) => ({
  number: e.number, importer: e.importer, type: e.type, entry_date: e.entryDate, paid_date: e.paidDate, liquidation: e.liquidation, liquidation_date: e.liquidationDate, reconciliation: e.reconciliation, rows: JSON.stringify(e.rows), as_of: e.asOf,
});
export function readProfile(data: Scoped): Profile & { told: boolean } {
  const p = data.list<ProfileRow>("profile")[0];
  return p ? { told: true, importers: JSON.parse(p.importers), corporation: !!p.corporation, bankReady: p.bank_ready, ownLawsuit: !!p.own_lawsuit, exported: JSON.parse(p.exported) }
    : { told: false, importers: [], corporation: true, bankReady: "unknown", ownLawsuit: false, exported: {} };
}
export function saveProfile(data: Scoped, p: Profile) {
  const row = { importers: JSON.stringify(p.importers), corporation: p.corporation, bank_ready: p.bankReady, own_lawsuit: p.ownLawsuit, exported: JSON.stringify(p.exported) };
  const old = data.list<ProfileRow>("profile")[0];
  return old ? data.update("profile", old.id, row) : data.insert("profile", row);
}
export const toClaim = (c: ClaimRow): Claim => ({ entry: c.entry, route: c.route, state: c.state, on: c.claim_on, reference: c.reference, reason: c.reason, paid: c.paid });
export const entryRows = (data: Scoped) => data.list<EntryRow>("entry", { order: "number", ...all });

/** With `past`, the book as it stood at the start of that day. `count` is the day that deadlines count from, and `today` the day for the person. */
export function openBook(ws: { id: string; data: Scoped }, past?: Day) {
  const count = past ?? countFrom(ws), day = past ?? today(ws);
  const { data } = ws;
  const rows = entryRows(data);
  const entries = rows.map(toEntry);
  const ids = new Map(rows.map((r) => [r.number, r.id]));
  const facts = Object.fromEntries(rows.map((r) => [r.number, { openProtest: !!r.open_protest, onDrawback: !!r.on_drawback }]));
  const claims = data.list<ClaimRow>("claim", all).map(toClaim);
  const profile = readProfile(data);
  const ledger = buildLedger({ entries, profile, facts, claims }, count, rules, day);
  const importers = importersSeen(entries), ask = mustAsk(entries, profile);
  const byNumber = new Map(entries.map((e) => [e.number, e]));
  const item = (finding: Finding): PackItem => ({ finding, entry: byNumber.get(finding.entry)! });
  return { ...ledger, entries, ids, profile, facts, importers, ask, today: day, count, item, items: ledger.findings.map(item) };
}
export type OpenBook = ReturnType<typeof openBook>;

/** What could be filed now if nothing had been claimed yet. Null when the claims make no difference to that sum. */
export function beforeClaims(book: OpenBook): { fileNow: number; claimed: number; left: number } | null {
  const act = (l: { findings: Finding[] }) => l.findings.filter((f) => f.standing === "act" && f.amountKind === "paid").length;
  const fresh = buildLedger({ entries: book.entries, profile: book.profile, facts: book.facts, claims: [] }, book.count, rules, book.today), left = act(book);
  return fresh.totals.fileNow === book.totals.fileNow ? null : { fileNow: fresh.totals.fileNow, claimed: act(fresh) - left, left };
}
