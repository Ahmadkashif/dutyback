import { dutyByAuthority } from "./classify.ts";
import type { Day } from "./dates.ts";
import { type Context, findingsFor } from "./findings.ts";
import type { Rules } from "./rules.ts";
import type { Authority, Claim, Entry, EntryFacts, Finding, Profile, Standing } from "./types.ts";

export type Book = { entries: Entry[]; profile: Profile; facts: Record<string, EntryFacts>; claims: Claim[] };
export type Totals = { paidDuty: Record<Authority, number>; fileNow: number; decide: number; waiting: number; filed: number; received: number; maybe: number; interest: number; nextDate: Day | null; entries: number };
const order: Standing[] = ["act", "late", "rejected", "decide", "check", "wait", "filed", "paid", "closed"];

/** The whole ledger, most urgent first: dated rows by date, then undated rows by what they need and by money. */
export function buildLedger(book: Book, today: Day, rules: Rules, here = today): { findings: Finding[]; totals: Totals } {
  const byEntry = new Map<string, Claim[]>();
  for (const c of book.claims) byEntry.set(c.entry, [...(byEntry.get(c.entry) ?? []), c]);
  const findings = book.entries.flatMap((e) => findingsFor(e, { today, here, rules, profile: book.profile, facts: book.facts[e.number], claims: byEntry.get(e.number) } satisfies Context));
  const live = (f: Finding) => !["filed", "paid", "closed"].includes(f.standing);
  findings.sort((a, b) => +live(b) - +live(a) || (a.actBy ?? "9999").localeCompare(b.actBy ?? "9999") || order.indexOf(a.standing) - order.indexOf(b.standing) || b.amount - a.amount || a.key.localeCompare(b.key));
  const paidDuty: Totals["paidDuty"] = { emergency: 0, surcharge: 0, china: 0, "forced-labor": 0, metals: 0, "other-special": 0, ordinary: 0 };
  for (const e of book.entries) for (const [k, n] of Object.entries(dutyByAuthority(e, rules))) paidDuty[k as Authority] += n;
  // Only duty the law gives back is added up as owed. Possible money is kept apart.
  const sum = (pick: (f: Finding) => boolean, what: "amount" | "interest" = "amount") => findings.filter(pick).reduce((n, f) => n + f[what], 0);
  const owed = (f: Finding) => f.amountKind === "paid";
  return {
    findings,
    totals: {
      paidDuty, entries: book.entries.length,
      fileNow: sum((f) => owed(f) && f.standing === "act"),
      decide: sum((f) => owed(f) && ["decide", "check", "rejected"].includes(f.standing)),
      waiting: sum((f) => owed(f) && f.standing === "wait"),
      filed: sum((f) => owed(f) && (f.standing === "filed" || (f.standing === "late" && f.title !== "Paid less than you were owed"))),
      received: book.claims.filter((c) => c.state === "paid").reduce((n, c) => n + (c.paid ?? 0), 0),
      maybe: sum((f) => !owed(f) && live(f)),
      interest: sum((f) => owed(f) && live(f), "interest"),
      nextDate: findings.find((f) => live(f) && f.actBy)?.actBy ?? null,
    },
  };
}
