"use client";
import { useState } from "react";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
/** What a share of the refund costs beside a flat price. The visitor puts in the share they were quoted. */
export function ShareSum({ monthly }: { monthly: number }) {
  const [refund, setRefund] = useState(6000), [share, setShare] = useState(20), [months, setMonths] = useState(4);
  const theirs = (refund * share) / 100, ours = monthly * months;
  const field = (id: string, label: string, value: number, set: (n: number) => void, min: number, max: number, step: number, show: string) => (
    <div><label htmlFor={id}>{label}</label><output htmlFor={id} className="num">{show}</output><input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(+e.target.value)} aria-valuetext={show} /></div>);
  const box = (name: string, cost: number) => (
    <div className="long"><p className="num"><b>{name}</b> You keep {usd(Math.max(0, refund - cost))}</p>
      <div className="container" aria-hidden="true"><i /><span className="num" style={{ width: `${Math.min(100, (cost / refund) * 100)}%` }} /></div>
      <p className="num cost">{usd(cost)} goes to {name === "A share" ? "the firm" : "Dutyback"}</p></div>);
  return (
    <div className="sharesum">
      <div className="knobs">{field("refund", "Your refund", refund, setRefund, 500, 60000, 500, usd(refund))}{field("share", "The share you were quoted", share, setShare, 4, 40, 1, `${share} percent`)}{field("months", "Months you use Dutyback", months, setMonths, 1, 12, 1, months === 1 ? "1 month" : `${months} months`)}</div>
      <div className="longs">{box("A share", theirs)}{box("A flat price", ours)}</div>
      <p role="status" className="verdict">{ours < theirs ? `The flat price costs you ${usd(theirs - ours)} less.` : ours === theirs ? "Both cost you the same." : `The share costs you ${usd(ours - theirs)} less. Take the share, or finish inside the free trial.`}</p>
    </div>
  );
}
