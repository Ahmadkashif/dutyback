import type { Metadata } from "next";
import { history } from "@/server/audit";
import { pageWorkspace } from "@/server/page";
import { zoneOf } from "@/server/zone";

export const metadata: Metadata = { title: "History" };

const said: Record<string, string> = { "workspace.zone": "changed the time zone", "report.loaded": "loaded a report", "report.undone": "undid a report", "entry.added": "typed in an entry", "entry.changed": "corrected an entry", "entry.deleted": "deleted an entry", "claim.filed": "recorded as filed", "claim.accepted": "recorded as accepted", "claim.rejected": "recorded as rejected", "claim.paid": "recorded as paid", "claim.dismissed": "closed without claiming", "claim.removed": "took back a record", "pack.approved": "approved papers", "pack.deleted": "deleted papers", "details.changed": "changed import details" };
const names: Record<string, string> = { importer: "importer number", type: "entry type", entry_date: "entry date", paid_date: "payment date", liquidation: "liquidation", liquidation_date: "liquidation date", rows: "tariff lines", open_protest: "open protest", on_drawback: "on drawback", note: "note" };
/** What a correction changed, in a few words. The full record is in the export. */
function changed(before: string | null, after: string | null) {
  if (!before || !after) return "";
  try {
    const a = JSON.parse(before), b = JSON.parse(after), short = (v: unknown) => (v === null || v === "" ? "empty" : v === 1 ? "yes" : v === 0 ? "no" : String(v).slice(0, 40));
    const list = Object.keys(b).filter((k) => names[k] && k in a).map((k) => (k === "rows" ? "tariff lines" : `${names[k]} from ${short(a[k])} to ${short(b[k])}`));
    return list.length ? `: ${list.join(", ")}` : "";
  } catch { return ""; }
}

export default async function Page() {
  const ws = await pageWorkspace(), when = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: zoneOf(ws).zone });
  return (
    <>
      <h1>History</h1>
      <p>The last 200 changes in this workspace. The full record is in the export.</p>
      <ul className="plainlist num">{history(ws.id, { count: 200 }).map((h) => (
        <li key={h.id}><span><time dateTime={h.at}>{when.format(new Date(h.at))}</time> {h.user_name}: {said[h.action] ?? h.action.replace(".", " ")}{h.subject && `, ${h.subject}`}{changed(h.before, h.after)}</span></li>
      ))}</ul>
    </>
  );
}
