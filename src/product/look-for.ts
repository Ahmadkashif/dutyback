import type { Day } from "../engine/dates.ts";
import { longDay } from "../engine/format.ts";
import { exclusions, fact, type Rules } from "../engine/rules.ts";

/** How many exclusions cover goods entered on this day, and the last day that is true. Once all have ended: the day the last one did. */
export function exclusionsNow(day: Day, { headings, items } = exclusions) {
  const live = items.map((x) => headings[x.heading]).filter((h) => h.from <= day && day <= h.through).map((h) => h.through).sort();
  return { live: live.length, all: items.length, through: live[0] ?? items.map((x) => headings[x.heading].through).sort().at(-1)! };
}
/** The last extensions were printed after the old end date. So we don't say that the exclusions are over until someone has looked after that date. */
const maybeLonger = "An extension can be printed a few days late.";
export function rulesExclusions(day: Day, x = exclusions) {
  const { live, all, through } = exclusionsNow(day, x), from = `taken from the official notices on ${longDay(x.checked)}`;
  if (live) return `All ${live} exclusions in force through ${longDay(through)}, ${from}.`;
  return `All ${all} exclusions, ${from}. ${x.checked > through ? "The" : "By those notices, the"} last of them ended on ${longDay(through)}.${x.checked > through ? "" : ` ${maybeLonger}`}`;
}

const ordinals = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];
const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const inWords = (n: number) => words[n] ?? String(n);
const years = (n: number) => (n === 1 ? "a year" : `${inWords(n)} years`);
/** The month of a day that we only know roughly: "March 2027". */
const month = (d: Day) => longDay(d).replace(/ \d+,/, "");

export type LookFor = { hts: string; law: string; back: string; stamp: string; tone?: string; question?: true };
/** Rows marked `question` are duty that only a broker can say more about, so they are not counted as money that can come back. */
export function kindsLine(rows: LookFor[]) {
  const sure = rows.filter((r) => !r.question).length, n = inWords(sure);
  return `${n[0].toUpperCase()}${n.slice(1)} kinds of duty can come back, each by its own route.${sure < rows.length ? ` About a ${ordinals[sure + 1]}, ask your broker.` : ""}`;
}
/** The home page's table of what can come back. Dates and numbers come from the rules, so the words change when a day has passed. */
export function lookFor(day: Day, rules: Rules, x = exclusions): LookFor[] {
  const { live, all, through } = exclusionsNow(day, x), order = `A court order of ${longDay(fact("class_order").value as Day)}`;
  return [
    { hts: "9903.01 and 9903.02", law: "Emergency tariffs, struck down", back: `Not liquidated, or liquidated in the last ${rules.capeDays} days: your broker can file today. You get the file customs asks for.`, stamp: "File now" },
    { hts: "The same, on old entries", law: "Emergency tariffs, liquidated long ago", stamp: rules.classOpen ? "File now" : "Get ready",
      back: rules.classOpen ? `${order} opened these to importers who never sued. Your broker can file now, and the government may appeal.` : `${order} opens these to importers who never sued. Customs ${day > rules.classReadyBy ? "had" : "has"} until about ${month(rules.classReadyBy)} to be ready, and the government may appeal.` },
    { hts: "9903.88", law: "China tariffs that began in 2018", back: live ? `${live} exclusions are in force through ${longDay(through)}. We check your tariff numbers against all of them and show you the official wording.` : `${x.checked > through ? "The" : "By the notices we have read, the"} last of ${all} exclusions ended on ${longDay(through)}. ${x.checked > through ? "" : `${maybeLonger} `}We still check your older entries against all of them and show you the official wording.`, stamp: "Check", tone: "ink" },
    { hts: "No trade agreement code", law: "Goods from Mexico, Canada, Korea and others", back: `The lower rate can often be claimed up to ${years(rules.ftaYears)} after import, when your supplier can prove the origin.`, stamp: "Ask", tone: "ink" },
    { hts: "Goods you sent out again", law: "Drawback", back: `Up to ${Math.round(rules.drawbackShare * 100)} percent of some duties can come back for ${years(rules.drawbackYears)}. We work out how much is worth asking about.`, stamp: "Ask", tone: "ink" },
    { hts: `${rules.forcedCodes.from} to ${rules.forcedCodes.through}`, law: `Forced-labor tariffs, since ${longDay(fact("forced_from").value as Day)}`, back: `Charged on goods from ${rules.forcedCodes.economies} economies, China included. If you sent the goods out again, or they qualify under USMCA, ask your broker whether this duty can come back too.`, stamp: "Ask", tone: "ink", question: true },
  ];
}
