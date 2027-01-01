// Which day a countdown starts from, so that it never shows a day too many.
import type { Day } from "../engine/dates.ts";
import { today } from "../server/zone.ts";

/** No rule we read says in which time zone a customs deadline ends. New York is the earliest of the mainland zones, so it is the strict choice. */
const CUSTOMS = "America/New_York";
/** The later of today in the workspace and today in New York. Use it for days left and for "has it passed". Dates that a person writes go by `today(ws)`. */
export function countFrom(ws: { id: string }): Day {
  const here = today(ws), there = new Intl.DateTimeFormat("en-CA", { timeZone: CUSTOMS, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return there > here ? there : here;
}
