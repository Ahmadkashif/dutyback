import type { Day } from "./dates.ts";

export const money = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const dollars = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
export const showEntry = (n: string) => `${n.slice(0, 3)}-${n.slice(3, 10)}-${n.slice(10)}`;
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const longDay = (d: Day | null) => (d ? `${months[+d.slice(5, 7) - 1]} ${+d.slice(8)}, ${d.slice(0, 4)}` : "not known");
export const shortDay = (d: Day) => `${months[+d.slice(5, 7) - 1].slice(0, 3)} ${+d.slice(8)}`;
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
