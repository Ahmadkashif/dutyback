import { addDays, daysBetween, type Day } from "./dates.ts";
import type { Rules } from "./rules.ts";

/** Interest on a refund: a yearly rate that changes by quarter, compounded daily. Whole cents out. */
export function interest(cents: number, from: Day, to: Day, corporation: boolean, rules: Pick<Rules, "rates">): number {
  if (cents <= 0 || to <= from) return 0;
  const table = corporation ? rules.rates.corporation : rules.rates.other;
  let total = cents;
  for (let i = 0, start = from; i < table.length && start < to; i++) {
    const [, percent] = table[i];
    const end = table[i + 1]?.[0] ?? addDays(to, 1);
    if (end <= start) continue;
    const stop = end < to ? end : to;
    total *= (1 + percent / 100 / 365) ** daysBetween(start, stop);
    start = stop;
  }
  return Math.round(total - cents);
}
