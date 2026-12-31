import { db } from "@/server/db";
import type { Person } from "./helpers";

let n = 1000;
export const nextNumber = () => `8SP${String(++n).padStart(8, "0")}`;
/** An open entry with $2,000 of emergency tariff. Money is in cents. */
export const newEntry = (more: Record<string, unknown> = {}) => ({
  number: nextNumber(), importer: "", type: "01", entryDate: "2026-02-10", paidDate: null, liquidation: "extended", liquidationDate: null, openProtest: false, onDrawback: false, note: "",
  rows: [{ line: 1, hts: "9903.01.24", duty: 200_000, value: 1_000_000, rate: 20, origin: "CN", claim: null, description: "" }, { line: 1, hts: "9503.00.0073", duty: 0, value: 1_000_000, rate: 0, origin: "CN", claim: null, description: "Toy trains" }], ...more,
});
export const report = (rows: string[] = [`${nextNumber()},02/10/2026,1,9903.01.24,"$2,000.00",Extended,`]) => ["Entry Number,Entry Date,Line Number,HTS Number,Duty Amount,Liquidation Status,Liquidation Date", ...rows].join("\n");
export function reportForm(csv = report(), more: Record<string, string> = { save: "1" }) {
  const f = new FormData();
  f.set("file", new File([csv], "secret-report.csv"));
  for (const [k, v] of Object.entries(more)) f.set(k, v);
  return f;
}
export async function firstKey(p: Person): Promise<string> {
  await p.ok("POST", "/api/entries", newEntry());
  return (await p.ok("GET", "/api/ledger")).findings.find((f: { standing: string }) => f.standing === "act").key;
}
export const claimId = (ws: string) => (db().prepare("select id from claim where workspace_id = ? order by created_at desc").get(ws) as { id: string }).id;
