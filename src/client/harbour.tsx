"use client";
import { type ReactNode, useState } from "react";
import { addDays } from "@/engine/dates";
import { dollars, longDay } from "@/engine/format";
import type { Harbour } from "@/product/harbour";

type Size = { W: number; H: number; quay: number; per: number; gap: number; w: number; h: number; ship: number[]; text: number; name: string };
const wide: Size = { W: 1440, H: 400, quay: 540, per: 4.7, gap: 78, w: 88, h: 34, ship: [150, 262], text: 17, name: "wide" };
const small: Size = { W: 390, H: 250, quay: 134, per: 1.5, gap: 28, w: 31, h: 17, ship: [16, 51], text: 11, name: "small" };

/** Containers on a quay that is 80 days long. Drawn twice, for a laptop and for a phone. */
function Scene({ at, n, s }: { at: Harbour; n: number; s: Size }) {
  const deck = s.H - s.h * 2.9, sea = deck + s.h * 1.15, x = (d: number) => s.quay + Math.min(d, 80) * s.per + (d > 80 ? s.gap + (d - 80) * s.per * 0.8 : 0);
  const left = s.quay - s.w * 1.55, right = x(80) + s.w * 0.62, k = s.h / 34, top = deck - s.h * 6.3, leg = [left + 12 * k, left + 82 * k], hull = deck - s.h * 0.8;
  return (
    <svg className={`scene ${s.name}`} viewBox={`0 0 ${s.W} ${s.H}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {/* the crane */}
      <g stroke="var(--ink)" strokeWidth={6 * k} fill="none" strokeLinecap="square">
        <path d={`M${leg[0]} ${deck}V${top}M${leg[1]} ${deck}V${top}M${leg[0]} ${deck - 74 * k}H${leg[1]}`} />
        <path strokeWidth={9 * k} d={`M${s.ship[0] - s.w * 0.9} ${top}H${leg[1] + 70 * k}`} />
        <path strokeWidth={3 * k} d={`M${leg[0]} ${top}L${(leg[0] + leg[1]) / 2} ${top - 62 * k}L${leg[1]} ${top}M${(leg[0] + leg[1]) / 2} ${top - 62 * k}L${s.ship[0] - s.w * 0.5} ${top}M${(leg[0] + leg[1]) / 2} ${top - 62 * k}L${leg[1] + 66 * k} ${top}M${leg[0]} ${deck - 74 * k}L${leg[1]} ${top}`} />
        <path strokeWidth={2 * k} d={`M${s.ship[1] - 20 * k} ${top}V${top + 44 * k}M${s.ship[1] + 20 * k} ${top}V${top + 44 * k}`} />
        <path strokeWidth={8 * k} d={`M${s.ship[1] - 30 * k} ${top + 46 * k}h${60 * k}`} />
      </g>
      <rect x={leg[0] - 34 * k} y={top + 8 * k} width={30 * k} height={24 * k} fill="var(--ink)" />
      {/* the ship */}
      <path d={`M-1200 ${hull}H${left - 14 * k}L${left - 50 * k} ${s.H}H-1200z`} fill="var(--red)" /><path d={`M-1200 ${hull}H${left - 14 * k}l${-9 * k} ${16 * k}H-1200z`} fill="#fff" />
      {/* entries, one stack each */}
      {at.stacks.map((c, i) => {
        const on = at.on[n][i], boxes = c.amount / at.box, d = c.age === null ? null : c.age + n, px = d === null ? s.ship[i] : x(d);
        const base = d === null || on ? (d === null ? hull : deck) : sea + s.h * 0.62;
        return (
          <g key={c.goods} className="stack" style={{ transform: `translate(${px}px, ${base}px) rotate(${on ? 0 : i % 2 ? 4 : -4}deg)` }}>
            {Array.from({ length: boxes }, (_, b) => (
              <g key={b} transform={`translate(${-s.w / 2} ${-(b + 1) * s.h})`}>
                <rect width={s.w} height={s.h} fill={on ? "var(--red)" : "var(--slip-deep)"} stroke={on ? "#7d0a1f" : "var(--ink)"} strokeWidth={1.6 * k} />
                <path d={Array.from({ length: 9 }, (_, j) => `M${(s.w / 10) * (j + 1)} ${s.h * 0.2}V${s.h * 0.8}`).join("")} stroke={on ? "#7d0a1f" : "#d59aa4"} strokeWidth={2 * k} />
              </g>))}
            <text y={-boxes * s.h - s.text * 0.55} textAnchor="middle" fontSize={s.text}>{s.name === "wide" ? dollars(c.amount) : `$${c.amount / 100_000}k`}</text>
          </g>
        );
      })}
      {/* sea and quay, in front of what has fallen in */}
      <path d={`M-1200 ${s.H + 400}V${sea}H2700V${s.H + 400}z`} fill="var(--ink)" />
      <path d={`M${right} ${sea}q${9 * k} ${-7 * k} ${18 * k} 0${`t${18 * k} 0`.repeat(130)}V${sea + 9 * k}H${right}z`} fill="var(--ink)" />
      <rect x={left} y={deck} width={right - left} height={s.H - deck + 2} fill="#fff" /><rect x={left} y={deck} width={right - left} height={7 * k} fill="var(--ink)" /><rect x={right - 12 * k} y={deck} width={12 * k} height={s.H - deck + 2} fill="var(--red)" />
      <g fontSize={s.text} fontWeight="700" textAnchor="middle">
        {[0, 20, 40, 60, 80].map((d) => <g key={d}>{d < 80 && <path d={`M${x(d)} ${deck + 7 * k}v${12 * k}`} stroke="var(--ink)" strokeWidth={2 * k} />}<text x={x(d)} y={deck + s.h * 0.68 + s.text * 0.7} fontSize={d === 80 ? s.text * 1.7 : s.text}>{d}</text></g>)}
        {s.name === "wide" && <><text x={x(40)} y={deck + s.h * 2.25} fontWeight="500">Days since customs liquidated the entry</text>
          <g fill="#fff" className="onsea"><path d={`M${x(180)} ${sea + 10}v18`} stroke="#fff" strokeWidth="2" /><text x={x(180)} y={sea + 48}>180</text><text x={x(120)} y={sea + 48} fontWeight="500">Wait for the court's program, or protest</text></g></>}
      </g>
    </svg>
  );
}

export function HarbourHero({ at, children }: { at: Harbour; children: ReactNode }) {
  const [n, set] = useState(0);
  const day = longDay(addDays(at.today, n)), file = dollars(at.file[n]), past = dollars(at.past[n]);
  return (
    <div className="harbour">
      <div className="wrap top">
        <div className="say">{children}</div>
        <div className="ticket">
          <label htmlFor="when">If you file on</label>
          <output htmlFor="when" className="num">{day}</output>
          <input id="when" type="range" min={0} max={at.span} value={n} onChange={(e) => set(+e.target.value)} aria-valuetext={`${day}. You can file for ${file}. ${past} is past day 80.`} />
          <dl className="num"><div><dt>You can file for</dt><dd className="big">{file}</dd></div><div><dt>Past day 80</dt><dd>{past}</dd></div></dl>
        </div>
      </div>
      <Scene at={at} n={n} s={wide} /><Scene at={at} n={n} s={small} />
      <p className="cap wrap">Drag the date. Each container is {dollars(at.box)} of emergency tariffs paid by a made-up importer. On the ship: entries customs has not liquidated. On the quay: 80 days to use the quick refund. Our own ledger works out every day you pick.</p>
    </div>
  );
}
