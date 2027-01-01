import type { Day } from "./dates.ts";

/** One tariff number on one line of an entry, as customs' ES-003 report lists it. Money is in cents. */
export type TariffRow = {
  line: number;
  hts: string; // digits only
  duty: number;
  value: number | null;
  rate: number | null; // percent
  origin: string | null; // two letters
  claim: string | null; // trade agreement code used at entry; "" when the report shows none, null when the report has no such column
  description: string | null;
};
export type Liquidation = "open" | "liquidated" | "extended" | "suspended" | "unknown";
export type Entry = {
  number: string; // 11 characters
  importer: string | null;
  type: string | null; // two digits
  entryDate: Day | null;
  paidDate: Day | null;
  liquidation: Liquidation;
  /** When liquidated: that date. When still open: the scheduled date, if the report has one. */
  liquidationDate: Day | null;
  reconciliation: boolean | null;
  rows: TariffRow[];
  /** The day the report was made or loaded. A status can change after it. */
  asOf: Day;
};

/** Special tariffs whose numbers and drawback rule are in rules/rules.json. */
export type SpecialGroup = "brazil" | "nicaragua" | "metals" | "autos" | "wood" | "chips" | "medicine" | "solar" | "drones" | "quartz";
export type Authority = "emergency" | "surcharge" | "china" | "forced-labor" | SpecialGroup | "other-special" | "ordinary";

export type Route = "refund-now" | "refund-old" | "refund-own-case" | "refund-check" | "correct" | "protest" | "exclusion" | "agreement" | "drawback" | "surcharge";
/** act: file it. decide: a person must choose. check: something is missing or unproven. wait: nothing to do yet. filed, paid and late describe a claim you recorded. */
export type Standing = "act" | "decide" | "check" | "wait" | "filed" | "late" | "rejected" | "paid" | "closed";

export type Finding = {
  key: string;
  entry: string;
  route: Route;
  standing: Standing;
  title: string;
  /** What to do next, in one sentence. */
  next: string;
  who: string;
  amount: number;
  /** paid: duty you paid that the law gives back. upto: the most it could be, if the facts fit. */
  amountKind: "paid" | "upto";
  interest: number;
  /** The legal or practical last day, and the last weekday before it. */
  deadline: Day | null;
  actBy: Day | null;
  deadlineWhy: string | null;
  /** The deadline rests on an estimated date. */
  estimated: boolean;
  warnings: string[];
  rules: string[];
  lines: number[];
};

export type Claim = {
  entry: string;
  route: string;
  state: "filed" | "accepted" | "rejected" | "paid" | "dismissed";
  on: Day;
  reference?: string | null;
  reason?: string | null;
  paid?: number | null;
};
export type Profile = {
  importers: string[]; // importer numbers that are yours; empty means not told yet
  corporation: boolean;
  bankReady: "yes" | "no" | "unknown";
  ownLawsuit: boolean;
  /** Tariff number to percent of the goods you later exported or destroyed. */
  exported: Record<string, number>;
};
/** What only the user knows about an entry. */
export type EntryFacts = { openProtest?: boolean; onDrawback?: boolean };
