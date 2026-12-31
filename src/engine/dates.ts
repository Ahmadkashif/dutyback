/** Dates are plain text, year-month-day. No clocks and no time zones, so a deadline never moves by a day. */
export type Day = string;
const DAY = 86400_000;
const at = (d: Day) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const text = (t: number): Day => new Date(t).toISOString().slice(0, 10);

export const isDay = (d: unknown): d is Day => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(at(d)) && text(at(d)) === d;
export const addDays = (d: Day, n: number): Day => text(at(d) + n * DAY);
export const daysBetween = (a: Day, b: Day): number => Math.round((at(b) - at(a)) / DAY);
export const earlier = (a: Day, b: Day): Day => (a < b ? a : b);

/** The same date some years on. 29 February becomes 28 February, the safer reading of a deadline. */
export function addYears(d: Day, n: number): Day {
  const y = String(+d.slice(0, 4) + n).padStart(4, "0");
  const same = `${y}-${d.slice(5)}`;
  return isDay(same) ? same : `${y}-02-28`;
}
const weekday = (d: Day) => new Date(at(d)).getUTCDay();
/** The last weekday on or before the deadline. Offices are shut at weekends, so we never count on the extra days. */
export const lastWeekday = (d: Day): Day => { const w = weekday(d); return w === 0 ? addDays(d, -2) : w === 6 ? addDays(d, -1) : d; };
export function addWorkingDays(d: Day, n: number): Day {
  let out = d;
  for (let left = n; left > 0; ) { out = addDays(out, 1); const w = weekday(out); if (w !== 0 && w !== 6) left--; }
  return out;
}

/**
 * Reads the dates found in customs reports: 2/14/2026, 02/14/26, 2026-02-14, 20260214, 14-Feb-2026, Feb 14, 2026,
 * and spreadsheet day numbers. Slashes are month first, as US reports write them.
 */
export function readDay(given: unknown): Day | null {
  if (given === null || given === undefined) return null;
  const s = String(given).trim().replace(/[T ]\d{1,2}:\d{2}.*$/, "");
  if (!s) return null;
  const make = (y: string | number, m: string | number, d: string | number) => {
    let year = +y; if (year < 100) year += 2000;
    const out = `${year}-${String(+m).padStart(2, "0")}-${String(+d).padStart(2, "0")}`;
    return isDay(out) && year >= 1990 && year <= 2100 ? out : null;
  };
  let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) return make(m[1], m[2], m[3]);
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(s))) return make(m[3], m[1], m[2]);
  if ((m = /^(20\d{2})(\d{2})(\d{2})$/.exec(s))) return make(m[1], m[2], m[3]);
  const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  const month = (x: string) => months.indexOf(x.slice(0, 3).toLowerCase()) + 1;
  if ((m = /^(\d{1,2})[- ]([A-Za-z]{3,9})\.?[-, ]+(\d{4}|\d{2})$/.exec(s)) && month(m[2])) return make(m[3], month(m[2]), m[1]);
  if ((m = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/.exec(s)) && month(m[1])) return make(m[3], month(m[1]), m[2]);
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 32000 && +s < 73000) return text(Date.UTC(1899, 11, 30) + Math.floor(+s) * DAY);
  return null;
}
