import type { ReactNode } from "react";
import { addDays, type Day, daysBetween } from "@/engine/dates";
import { count, longDay, money, shortDay, showEntry } from "@/engine/format";
import type { PackItem } from "@/engine/packet";
import type { Entry, Finding, Standing } from "@/engine/types";

export const standingName: Record<Standing, string> = { act: "File now", decide: "Decide", check: "Check", wait: "Wait", filed: "Filed", late: "Chase", rejected: "Rejected", paid: "Paid", closed: "Closed" };
export const Tag = ({ of }: { of: Standing }) => <span className={`tag ${of}`}>{standingName[of]}</span>;

export function ActBy({ f, today }: { f: Finding; today: Day }) {
  if (!f.actBy) return <div className="by none"><b>{{ paid: "Paid", closed: "Closed", filed: "Filed", late: "Overdue" }[f.standing as string] ?? "No date"}</b><span>{f.standing === "act" ? "File when ready" : f.standing === "wait" ? "Nothing to file yet" : ""}</span></div>;
  const left = daysBetween(today, f.actBy);
  return <div className={`by num${left <= 14 ? " soon" : ""}`}><span className="vh">Act by </span><b><time dateTime={f.actBy}>{shortDay(f.actBy)}</time></b><span>{left < 0 ? "Weekend deadline, file today" : left === 0 ? "Today" : `${count(left, "day")} left`}{left > 270 && `, ${f.actBy.slice(0, 4)}`}{f.estimated && ","}</span>{f.estimated && <> <span>estimate</span></>}</div>;
}

/** Where an entry stands on customs' clock: liquidation, day 80, day 180, and today. */
export function Rail({ e, today, days = [80, 180] }: { e: Entry; today: Day; days?: [number, number] }) {
  const W = 200, x = (d: number) => 6 + Math.min(d, 200) / 200 * (W - 12), y = 13;
  if (e.liquidation !== "liquidated" || !e.liquidationDate) {
    const label = { open: "Not liquidated yet", extended: "Liquidation extended", suspended: "Liquidation suspended", unknown: "Liquidation not known", liquidated: "Liquidation date missing" }[e.liquidation];
    return <svg className="rail" viewBox={`0 0 ${W} 34`} role="img" aria-label={label}><line x1="6" x2={W - 6} y1={y} y2={y} stroke="var(--soft)" strokeWidth="2" strokeDasharray="3 5" /><text x="6" y="30">{label}</text></svg>;
  }
  const age = daysBetween(e.liquidationDate, today), at = x(Math.max(age, 0));
  const past = age > 200 ? `${age} days since liquidation` : `Day ${age} since liquidation`;
  return (
    <svg className="rail" viewBox={`0 0 ${W} 34`} role="img" aria-label={`${past}. Quick refund route ends on day ${days[0]}, ${longDay(addDays(e.liquidationDate, days[0]))}. Protest ends on day ${days[1]}, ${longDay(addDays(e.liquidationDate, days[1]))}.`}>
      <line x1={x(0)} x2={x(days[0])} y1={y} y2={y} stroke="var(--red)" strokeWidth="6" />
      <line x1={x(days[0])} x2={x(days[1])} y1={y} y2={y} stroke="var(--slip-line)" strokeWidth="6" />
      <line x1={x(days[1])} x2={x(200)} y1={y} y2={y} stroke="var(--slip-line)" strokeWidth="2" />
      <text x={x(0)} y="30">0</text><text x={x(days[0])} y="30" textAnchor="middle">{days[0]}</text><text x={x(days[1])} y="30" textAnchor="middle">{days[1]}</text>
      <path d={`M${at} ${y - 3}l-5-9h10z`} fill="var(--ink)" /><line x1={at} x2={at} y1={y - 5} y2={y + 6} stroke="var(--ink)" strokeWidth="2" />
    </svg>
  );
}

export function SlipRow({ item: { finding: f, entry: e }, today, pick, href, level = 3 }: { item: PackItem; today: Day; pick?: ReactNode; href?: string; level?: 2 | 3 }) {
  const H = `h${level}` as "h2" | "h3";
  return (
    <li>
      {pick}
      <ActBy f={f} today={today} />
      <div className="what">
        <H style={{ fontStretch: "100%", fontSize: "1.05rem", lineHeight: 1.3 }}>{f.title}</H>
        <p>{f.next}</p>
        <div className="meta"><Tag of={f.standing} /> <span className="num">Entry {href ? <a href={href}>{showEntry(e.number)}</a> : showEntry(e.number)}</span>{f.warnings.length > 0 && <span>{count(f.warnings.length, "note")}</span>}</div>
      </div>
      <div className="railbox"><Rail e={e} today={today} /></div>
      <div className="sum num"><b>{f.amountKind === "upto" && <span>up to </span>}{money(f.amount)}</b>{f.interest > 0 && <span>plus about {money(f.interest)} interest</span>}</div>
    </li>
  );
}
