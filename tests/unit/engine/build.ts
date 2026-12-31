import type { Entry, Profile, TariffRow } from "@/engine/types";
export const me: Profile = { importers: ["12-3456789"], corporation: true, bankReady: "yes", ownLawsuit: false, exported: {} };
export const row = (hts: string, duty: number, more: Partial<TariffRow> = {}): TariffRow => ({ line: 1, hts: hts.replaceAll(".", ""), duty: Math.round(duty * 100), value: 1_000_000, rate: null, origin: null, claim: null, description: null, ...more });
export const entry = (more: Partial<Entry> = {}): Entry => ({ number: "8SP01234567", importer: "12-3456789", type: "01", entryDate: "2025-06-02", paidDate: null, liquidation: "open", liquidationDate: null, reconciliation: null, asOf: "2026-12-31", rows: [row("9903.01.24", 2000), row("9503.00.0073", 0)], ...more });
