import { authority, dots, dutyByAuthority, type Line, linesOf } from "./classify.ts";
import { addDays, addWorkingDays, addYears, type Day, daysBetween, earlier, lastWeekday } from "./dates.ts";
import { longDay, money } from "./format.ts";
import { interest } from "./interest.ts";
import { type Covers, exclusions, fact, type Rules } from "./rules.ts";
import type { Claim, Entry, EntryFacts, Finding, Profile, Route, Standing } from "./types.ts";

type Given = Partial<Finding> & Pick<Finding, "standing" | "title" | "next" | "amount" | "rules">;
/** Deadlines count from `today`. `here` is the day for the person who uses it, for interest and for days since a claim. It is the same as `today` unless it is given. */
export type Context = { today: Day; here?: Day; rules: Rules; profile: Profile; facts?: EntryFacts; claims?: Claim[]; /** See `mustAsk`. */ askImporter?: boolean };

const importerKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+/, "");
export const isMine = (importer: string | null, profile: Profile) => !profile.importers.length || !importer || profile.importers.some((i) => importerKey(i) === importerKey(importer));

/** The importer numbers on these entries, the most frequent first. */
export function importersSeen(entries: Pick<Entry, "importer">[]): { number: string; entries: number }[] {
  const seen = new Map<string, { number: string; entries: number }>();
  for (const { importer } of entries) if (importer) { const k = importerKey(importer), s = seen.get(k); if (s) s.entries++; else seen.set(k, { number: importer, entries: 1 }); }
  return [...seen.values()].sort((a, b) => b.entries - a.entries || a.number.localeCompare(b.number));
}
/** The entries name more than one importer, and nobody has said which one is the user. Until then no named entry counts as theirs. */
export const mustAsk = (entries: Pick<Entry, "importer">[], profile: Profile) => !profile.importers.length && importersSeen(entries).length > 1;
const unsettled = (e: Entry, ctx: Context) => !!ctx.askImporter && !!e.importer;

/** Where the entry stands today, with the date the law would have liquidated it if the report is old. */
export function liquidationToday(e: Entry, today: Day, rules: Rules) {
  const deemed = e.entryDate ? addYears(e.entryDate, rules.deemedYears) : null;
  // The report said "open", but a scheduled date or the one-year limit has passed since.
  const scheduledPassed = e.liquidation === "open" && !!e.liquidationDate && e.liquidationDate <= today;
  const overdue = e.liquidation === "open" && !scheduledPassed && !!deemed && deemed <= today;
  return {
    isFinal: e.liquidation === "liquidated",
    date: e.liquidation === "liquidated" ? e.liquidationDate : null,
    age: e.liquidation === "liquidated" && e.liquidationDate ? daysBetween(e.liquidationDate, today) : null,
    uncertain: scheduledPassed || overdue,
    likelyDate: scheduledPassed ? e.liquidationDate : overdue ? deemed : null,
    stale: daysBetween(e.asOf, today) > 14,
  };
}

/** The last day to fix an entry: by correction while it is open, by protest once it is liquidated. */
export function correctionDeadline(e: Entry, today: Day, rules: Rules): { route: "correct" | "protest"; day: Day; why: string; estimated: boolean; rules: string[] } | null {
  const liq = liquidationToday(e, today, rules);
  if (liq.date) return { route: "protest", day: addDays(liq.date, rules.protestDays), why: `${rules.protestDays} days after liquidation on ${longDay(liq.date)}`, estimated: false, rules: ["protest_days"] };
  if (e.liquidation === "liquidated" || e.liquidation === "unknown" || !e.entryDate || liq.uncertain) return null;
  if (e.liquidation !== "open") return null; // extended and suspended entries follow their own limits
  const cycle = addDays(e.entryDate, rules.liqCycle);
  const scheduled = e.liquidationDate ?? cycle;
  const byEntry = addDays(e.entryDate, rules.pscDays), byLiq = addDays(scheduled, -rules.pscBeforeLiq);
  const day = earlier(byEntry, byLiq);
  return { route: "correct", day, estimated: !e.liquidationDate, rules: ["psc_days", "psc_before_liq", ...(e.liquidationDate ? [] : ["liq_cycle"])], why: day === byEntry ? `${rules.pscDays} days after entry` : `${rules.pscBeforeLiq} days before ${e.liquidationDate ? "the scheduled" : "the usual"} liquidation on ${longDay(scheduled)}` };
}

/** Some special tariffs may come back with a late trade agreement claim or with drawback. We say so, and never add them to a sum. */
const wouldClaim = "Ask your broker: would a late claim bring that duty back too?";
const askForced = {
  forced_usmca: `Goods that enter free under USMCA don't pay the forced-labor tariff. ${wouldClaim}`,
  forced_cafta: `Textiles and clothing that enter free under CAFTA-DR don't pay the forced-labor tariff. ${wouldClaim}`,
};
const apart = " It is not in this sum.";
const paid = (l: Line, rules: Rules) => new Set(l.rows.filter((r) => r.duty > 0).map((r) => authority(r.hts, rules)));
/** The rule that frees these goods from the forced-labor tariff under an agreement nobody claimed. */
function forcedFree(l: Line, rules: Rules): keyof typeof askForced | null {
  const g = l.goods;
  if (!g?.origin || g.claim || !paid(l, rules).has("forced-labor")) return null;
  if (g.origin in rules.forcedUsmca) return "forced_usmca";
  const { countries, chapters: [from, through] } = rules.forcedCafta, chapter = +g.hts.slice(0, 2);
  return countries.includes(g.origin) && from <= chapter && chapter <= through ? "forced_cafta" : null;
}
/** What to say about each special tariff that we leave out of a drawback sum, by the rule in force on the entry date. */
function leftOut(lines: Line[], entryDate: Day, rules: Rules): { says: string; covers: Covers; rule?: string }[] {
  const on = new Set(lines.flatMap((l) => [...paid(l, rules)]));
  return [
    ...(on.has("forced-labor") ? [{ covers: "yes" as const, rule: "forced_drawback", says: `Customs said on ${longDay(fact("forced_drawback").value as Day)} that drawback can cover the forced-labor tariff too. Ask a drawback broker to check it.${apart}` }] : []),
    ...rules.special.filter((g) => on.has(g.group)).map((g) => ({ ...(g.drawback.filter((d) => d.from <= entryDate).at(-1) ?? g.drawback[0]), rule: g.rule })),
    ...(on.has("surcharge") ? [{ covers: "unsaid" as const, rule: "s122_window", says: "The 2026 surcharge is left out. Its proclamation doesn't say whether drawback covers it. Ask a drawback broker." }] : []),
    ...(on.has("other-special") ? [{ covers: "unsaid" as const, says: "Another special tariff is left out. Ask a drawback broker whether it can come back." }] : []),
  ];
}
/** Extensions are printed after the old end date. Until someone has looked after that date, an entry made later gets a question, not silence. */
function endedFor(e: Entry, lines: Line[], today: Day, rules: Rules, x = exclusions): string[] {
  const fix = correctionDeadline(e, today, rules);
  if (fix && fix.day < today) return [];
  const ends = lines.flatMap((l) => l.goods ? l.rows.filter((r) => r.duty > 0).flatMap((r) => x.items.filter((i) => i.codes.some((c) => c.replaceAll(".", "") === l.goods!.hts) && i.duty.includes(dots(r.hts))).map((i) => x.headings[i.heading].through)) : []).sort();
  const end = ends.at(-1);
  return end && end < e.entryDate! && x.checked <= end ? [`A China tariff exclusion for this tariff number ended on ${longDay(end)}, by the notices we have read. An extension can be printed a few days late. Ask your broker whether there is one.`] : [];
}
/** The same questions for an entry where no claim is listed that could carry them, because no other duty was paid. */
export function questionsOn(e: Entry, findings: Finding[], ctx: Context): string[] {
  const { today, rules, profile } = ctx;
  if (!e.entryDate || unsettled(e, ctx) || !isMine(e.importer, profile)) return [];
  const without = (route: Route) => (l: Line) => !findings.some((f) => f.route === route && f.lines.includes(l.line)), lines = linesOf(e);
  const free = addYears(e.entryDate, rules.ftaYears) >= today ? lines.filter(without("agreement")).flatMap((l) => forcedFree(l, rules) ?? []) : [];
  const sent = addYears(e.entryDate, rules.drawbackYears) >= today ? lines.filter((l) => l.goods && profile.exported[l.goods.hts] > 0).filter(without("drawback")) : [];
  return [...endedFor(e, lines, today, rules), ...[...new Set(free)].map((id) => askForced[id]), ...leftOut(sent, e.entryDate, rules).filter((x) => x.covers === "yes").map((x) => x.says.replace(apart, ""))];
}

/** Everything one entry may be owed, with the last day for each. */
export function findingsFor(e: Entry, ctx: Context): Finding[] {
  const { today, rules, profile } = ctx, here = ctx.here ?? today;
  const facts = ctx.facts ?? {}, ask = unsettled(e, ctx), mine = !ask && isMine(e.importer, profile);
  const out: Finding[] = [];
  const liq = liquidationToday(e, today, rules);
  const duty = dutyByAuthority(e, rules);
  const lines = linesOf(e);
  const paidOn = e.paidDate ?? (e.entryDate ? addWorkingDays(e.entryDate, rules.depositDays) : null);
  const interestOn = (cents: number, from = paidOn) => (from ? interest(cents, from, here, profile.corporation, rules) : 0);
  const claimOf = (route: Route) => ctx.claims?.filter((c) => c.route === (route.startsWith("refund") ? "refund" : route)).at(-1);

  const add = (route: Route, g: Given, tag = "") => {
    const claimKey = (route.startsWith("refund") ? "refund" : route) + tag;
    const f: Finding = {
      who: "You or the broker that filed the entry", amountKind: "upto", interest: 0, deadline: null, deadlineWhy: null, estimated: false, warnings: [], lines: [],
      ...g, route, entry: e.number, key: `${e.number}:${claimKey}`, actBy: g.deadline ? lastWeekday(g.deadline) : null,
    };
    if (liq.stale && !["closed"].includes(f.standing) && e.liquidation !== "liquidated") f.warnings.push(`This status is from ${longDay(e.asOf)}. Load a new report before you file.`);
    if (e.liquidation === "extended") f.warnings.push("Liquidation was extended. Customs pays when the entry liquidates, so it takes longer.");
    if (e.liquidation === "suspended") f.warnings.push("Liquidation is suspended. Customs pays when the hold ends, so it takes longer.");
    const claim = ctx.claims?.filter((c) => c.route === claimKey).at(-1);
    if (claim) applyClaim(f, claim, ctx);
    out.push(f);
  };

  // 1. Emergency tariffs.
  if (duty.emergency > 0) {
    const base = { amount: duty.emergency, amountKind: "paid" as const, interest: interestOn(duty.emergency), lines: lines.filter((l) => l.rows.some((r) => r.duty > 0 && authority(r.hts, rules) === "emergency")).map((l) => l.line) };
    const warnings: string[] = [];
    if (profile.bankReady !== "yes") warnings.push(profile.bankReady === "no" ? "Your bank details are not set up with customs. The refund will be held until they are." : "Check that your bank details are set up with customs. Refunds without them are held.");
    const otherFix = correctionsOn(e, rules).length > 0;
    if (otherFix && !liq.isFinal) warnings.push("Fix the other mistakes on this entry first. After customs accepts the refund declaration, corrections must wait until it liquidates.");
    if (ask) {
      const limit = [rules.capeDays, ...(rules.classOpen ? [] : [rules.protestDays])].find((n) => !!liq.date && addDays(liq.date, n) >= today), last = limit ? addDays(liq.date!, limit) : null;
      add("refund-check", { ...base, warnings, standing: "check", title: "Is this importer number yours?", next: `The importer on this entry is ${e.importer}. Say whether that is you. If a courier or a supplier was the importer, only they or their broker can file.`, who: "You",
        deadline: last, deadlineWhy: last ? `${limit} days after liquidation on ${longDay(liq.date)}` : null, rules: ["cape_who"] });
    } else if (!mine)
      add("refund-check", { ...base, warnings, standing: "check", title: "Another company is the importer of record", next: `Ask the importer on this entry (${e.importer}) to claim and pass the refund to you. Only they or their broker can file.`, who: "The importer on the entry", rules: ["cape_who"] });
    else if (facts.onDrawback)
      add("refund-check", { ...base, warnings, standing: "check", title: "On a drawback claim", next: "Ask your broker whether the drawback claim already covers this duty. Customs refuses a refund declaration for an entry on drawback.", who: "Your broker", rules: ["cape_drawback_block"] });
    else if (e.type && rules.blockedTypes.includes(e.type))
      add("refund-check", { ...base, warnings, standing: "check", title: `Entry type ${e.type} is not accepted`, next: ["21", "22"].includes(e.type) ? "Claim on the warehouse withdrawal entries instead. Ask your broker for their numbers." : "Ask your broker which entry should carry the claim. The refund tool refuses this type.", who: "Your broker", rules: ["cape_types_blocked"] });
    else if (!e.entryDate || e.entryDate < rules.ieepaFrom || e.entryDate > rules.ieepaTo)
      add("refund-check", { ...base, warnings, standing: "check", title: e.entryDate ? "Entry date is outside the emergency tariff period" : "No entry date", next: `Check the entry date and tariff numbers with your broker. Emergency tariffs applied to goods entered from ${longDay(rules.ieepaFrom)} to ${longDay(rules.ieepaTo)}.`, who: "Your broker", rules: ["ieepa_from", "ieepa_to", "ieepa_codes"] });
    else if (profile.ownLawsuit)
      add("refund-own-case", { ...base, warnings, standing: "decide", title: "Covered by your own lawsuit", next: "Ask your trade lawyer which entries your court order covers and when to file.", who: "Your trade lawyer", rules: ["class_outside"] });
    else if (e.liquidation === "unknown" || (liq.isFinal && !liq.date) || liq.uncertain)
      add("refund-check", { ...base, warnings, standing: "check", title: liq.uncertain ? "Probably liquidated since your report" : "Liquidation date missing",
        next: liq.uncertain ? `Customs was due to liquidate this entry by ${longDay(liq.likelyDate)}. Load a new report today, because the ${rules.capeDays} days to file may be running.` : "Add Liquidation Status and Liquidation Date to the ACE report and load it again.",
        deadline: liq.likelyDate && addDays(liq.likelyDate, rules.capeDays) >= today ? addDays(liq.likelyDate, rules.capeDays) : null, deadlineWhy: liq.likelyDate ? `${rules.capeDays} days after the likely liquidation` : null, estimated: true, rules: ["cape_days", "deemed_years"] });
    else if (!liq.isFinal || liq.age! <= rules.capeDays) {
      const last = liq.date ? addDays(liq.date, rules.capeDays) : null;
      add("refund-now", { ...base, warnings: [...warnings, ...(facts.openProtest ? ["An open protest blocks this. Ask your broker about withdrawing it before you file."] : [])], standing: facts.openProtest ? "decide" : "act",
        title: "Emergency tariff refund, ready to file", next: facts.openProtest ? "Decide with your broker whether to withdraw the protest, then file the refund declaration." : "File a refund declaration in ACE with the entry number file, or send it to the broker that filed the entry.",
        deadline: last, deadlineWhy: last ? `${rules.capeDays} days after liquidation on ${longDay(liq.date)}. After that it moves to the slower court route` : null, rules: ["scotus", "cape_days", "cape_who", "cape_file", "cape_locked", "cape_ach", ...(facts.openProtest ? ["cape_protest_block"] : [])] });
    } else {
      const protestBy = addDays(liq.date!, rules.protestDays);
      const canProtest = protestBy >= today && !facts.openProtest;
      if (rules.classOpen)
        add("refund-old", { ...base, warnings: [...warnings, "The government may still appeal the order for old entries."], standing: facts.openProtest ? "decide" : "act", title: "Emergency tariff refund on an old entry", next: facts.openProtest ? "Ask your broker whether to withdraw the open protest, then file." : "File a refund declaration in ACE, or send the file to the broker that filed the entry.", rules: ["class_order", "class_open", "class_appeal", "cape_who", "cape_ach"] });
      else
        add("refund-old", { ...base, warnings: [...warnings, "The government may still appeal the order for old entries."], standing: canProtest ? "decide" : "wait", title: "Old entry, covered by the December court order",
          next: canProtest ? "Choose with a trade lawyer: wait for customs to open filing, or protest now as a backup. An open protest can block the refund declaration later." : `Get ready and wait. Customs ${today > rules.classReadyBy ? "was" : "is"} due to say by ${longDay(rules.classReadyBy)} that it can take this claim.${today > rules.classReadyBy ? " Ask your broker whether it has." : ""}`,
          who: canProtest ? "A trade lawyer or your broker" : "You or the broker that filed the entry", deadline: canProtest ? protestBy : null, deadlineWhy: canProtest ? `${rules.protestDays} days after liquidation on ${longDay(liq.date)}, the last day to protest` : null,
          rules: ["class_order", "class_program_by", "class_ready_by", "class_appeal", ...(canProtest ? ["protest_days", "cape_protest_block"] : []), "sue_years", "sue_tolled"] });
    }
  }

  // 2. The temporary surcharge. In court, no refund process.
  if (duty.surcharge > 0 && mine) {
    const by = liq.date ? addDays(liq.date, rules.protestDays) : null;
    const late = by !== null && by < today;
    add("surcharge", { amount: duty.surcharge, lines: [], standing: late ? "closed" : by ? "decide" : "wait", title: "Temporary 10 percent surcharge, still in court",
      next: late ? `The ${rules.protestDays} days to protest have passed. Ask a trade lawyer if this amount matters to you.` : by ? "Ask a trade lawyer whether to protest now to keep your place. Nothing is refunded yet." : "Nothing to file yet. We will show the protest date once the entry liquidates.",
      who: "A trade lawyer", deadline: late ? null : by, deadlineWhy: by ? `${rules.protestDays} days after liquidation on ${longDay(liq.date)}` : null, rules: ["s122_window", "s122_case", "protest_days"] });
  }

  const fix = correctionDeadline(e, today, rules);
  const fixable = !!fix && fix.day >= today;
  const how = (f: NonNullable<typeof fix>) => (f.route === "correct" ? "file a correction" : "file a protest");
  const fixPart = fix ? { deadline: fixable ? fix.day : null, deadlineWhy: fix.why, estimated: fix.estimated } : { warnings: ["We can't work out the last day to fix this entry. Ask your broker for its liquidation status."] };
  if (mine) {
    // 3. Product exclusions from the China tariffs, and 4. sums that don't add up.
    for (const c of correctionsOn(e, rules)) {
      const standing: Standing = fix && !fixable ? "closed" : "check";
      add(c.route, { amount: c.amount, lines: [c.line], standing, title: c.title, who: "Your broker", interest: 0, ...fixPart,
        next: standing === "closed" ? `The last day to fix this was ${longDay(fix!.day)}. Ask your broker if another route is open.` : c.route === "exclusion" ? `Compare your goods with the official wording. If they match, ask your broker to ${fix ? how(fix) : "fix it"}.` : `Ask your broker to check the sum${fix ? ` and, if it is wrong, ${how(fix)}` : ""}.`,
        rules: fix?.rules ?? [], ...(c.detail ? { warnings: [c.detail, ...("warnings" in fixPart ? fixPart.warnings! : [])] } : {}) }, `:${c.line}`);
    }

    // 5. Trade agreements nobody claimed.
    if (e.entryDate) {
      const by = addYears(e.entryDate, rules.ftaYears);
      for (const l of lines) {
        const g = l.goods;
        if (!g?.origin || !rules.fta[g.origin] || g.duty <= 0 || g.claim) continue;
        const late = by < today, also = late ? null : forcedFree(l, rules);
        add("agreement", { amount: g.duty, lines: [l.line], standing: late ? "closed" : "check", title: `${rules.fta[g.origin]} rate may not have been claimed`,
          next: late ? "The one year to claim has passed." : "Ask your supplier for a certificate of origin. If the goods qualify, your broker can claim the duty back.", who: "Your supplier, then your broker", deadline: late ? null : by, deadlineWhy: `1 year after import on ${longDay(e.entryDate)}`,
          warnings: ["Coming from the country is not enough. The goods must meet the agreement's origin rules.", ...(also ? [askForced[also] + apart] : [])], rules: ["fta_years", "fta_countries", ...(also ? [also] : [])] }, `:${l.line}`);
      }

      // 6. Drawback on goods that left the country again.
      const by5 = addYears(e.entryDate, rules.drawbackYears);
      const back = lines.map((l) => ({ l, share: (l.goods && profile.exported[l.goods.hts]) || 0 })).filter((x) => x.share > 0);
      const amount = back.reduce((n, { l, share }) => n + l.rows.filter((r) => ["ordinary", "china"].includes(authority(r.hts, rules))).reduce((m, r) => m + r.duty, 0) * (share / 100) * rules.drawbackShare, 0);
      const out5 = by5 < today ? [] : leftOut(back.map((x) => x.l), e.entryDate, rules);
      if (amount >= 1)
        add("drawback", { amount: Math.floor(amount), lines: back.map((x) => x.l.line), standing: by5 < today ? "closed" : "check", title: "Goods you exported or destroyed", next: by5 < today ? "The five years to claim have passed." : "Collect proof of export or destruction and ask a drawback broker for a quote.", who: "A drawback broker",
          deadline: by5 < today ? null : by5, deadlineWhy: `5 years after import on ${longDay(e.entryDate)}`, warnings: [...(duty.emergency > 0 && !["accepted", "paid"].includes(claimOf("refund-now")?.state ?? "") ? ["Claim the emergency tariff refund first. Customs refuses it for an entry on drawback."] : []), ...out5.map((x) => x.says)], rules: ["drawback_years", "drawback_share", ...out5.flatMap((x) => x.rule ?? [])] });
    }
  }
  return out;
}

type Correction = { route: "exclusion" | "correct"; line: number; amount: number; title: string; detail?: string };
/** Mistakes on the entry itself: a China tariff exclusion that may fit, or duty above rate times value. */
export function correctionsOn(e: Entry, rules: Rules): Correction[] {
  const out: Correction[] = [];
  for (const l of linesOf(e)) {
    const g = l.goods;
    if (g && e.entryDate && !l.rows.some((r) => exclusions.headings[`${dots(r.hts)}`])) {
      for (const r of l.rows.filter((x) => x.duty > 0 && authority(x.hts, rules) === "china")) {
        const match = exclusionsFor(g.hts, r.hts, e.entryDate);
        if (match.length) { out.push({ route: "exclusion", line: l.line, amount: r.duty, title: `China tariff exclusion may cover ${dots(g.hts)}`, detail: `${match.length === 1 ? "1 exclusion uses" : `${match.length} exclusions use`} this tariff number. ${match.some((m) => !/^Every product/.test(m.text)) ? "Your goods must match its exact wording." : "It covers every product under the number."}` }); break; }
      }
    }
    for (const r of l.rows) {
      const value = r.value || g?.value;
      if (r.rate === null || !value || r.duty <= 0 || authority(r.hts, rules) === "emergency") continue;
      const should = Math.round((value * r.rate) / 100), over = r.duty - should;
      if (over > 200 && over > should * 0.01) out.push({ route: "correct", line: l.line, amount: over, title: `Duty on ${dots(r.hts)} is more than rate times value`, detail: `${r.rate}% of ${money(value)} is ${money(should)}, but ${money(r.duty)} was paid.` });
    }
  }
  // One of each kind for a line: the largest.
  return [...new Map(out.sort((a, b) => a.amount - b.amount).map((c) => [`${c.route}:${c.line}`, c])).values()].sort((a, b) => a.line - b.line);
}
export function exclusionsFor(goods: string, dutyCode: string, entryDate: Day) {
  return exclusions.items.filter((x) => x.codes.some((c) => c.replaceAll(".", "") === goods) && x.duty.includes(dots(dutyCode)) && exclusions.headings[x.heading].from <= entryDate && entryDate <= exclusions.headings[x.heading].through);
}

/** The words customs sends back, and what to do about each. */
export const refusals: { match: RegExp; says: string; next: string }[] = [
  { match: /final liquidation/i, says: "Entry summary is in final liquidation status", next: `It was liquidated more than ${fact("cape_days").value} days ago. Keep it for the old-entry route under the December court order, and ask about a protest if it is inside ${fact("protest_days").value} days.` },
  { match: /no ieepa/i, says: "No IEEPA HTS on entry", next: "Customs sees no emergency tariff on it. Check the entry's tariff numbers with your broker." },
  { match: /protest/i, says: "Protest on entry", next: "Ask your broker whether to withdraw the protest, then file again." },
  { match: /drawback/i, says: "Entry on drawback", next: "Ask your broker whether the drawback claim already covers this duty." },
  { match: /entry type/i, says: "Entry type not allowed", next: "Ask your broker which entry should carry the claim. For warehouse goods it is the withdrawal." },
  { match: /recon/i, says: "Recon already filed for entry summary", next: "Ask your broker to handle it through the reconciliation entry." },
  { match: /account mismatch|importer/i, says: "Account mismatch", next: "The entry is under another importer number. File it from that account." },
  { match: /filer code/i, says: "Filer code not matching", next: "Only the broker that filed the entry can file for it. Send it to them, or file it yourself as importer." },
  { match: /calculate duty/i, says: "Unable to calculate duty", next: "Customs can't finish the sum yet, often because liquidation is extended. Write to customs with the claim number." },
  { match: /relationship|sequence|invalid hts|value/i, says: "HTS relationship mismatch or invalid HTS", next: "A tariff line needs a correction first. Ask your broker to fix it, then file again." },
  { match: /format|length|duplicate|batch|initial/i, says: "Wrong entry number", next: "Check the entry number against the broker's papers, then file again." },
];
export const refusalNext = (reason: string | null | undefined) => refusals.find((r) => r.match.test(reason ?? ""))?.next ?? "Ask the broker that filed the entry what customs needs, then file again.";

function applyClaim(f: Finding, c: Claim, { today, here = today, rules }: Context) {
  const days = daysBetween(c.on, here);
  if (c.state === "dismissed") Object.assign(f, { standing: "closed", next: c.reason ? `You closed this: ${c.reason}` : "You closed this.", deadline: null, actBy: null });
  if (c.state === "rejected") Object.assign(f, { standing: "rejected", title: `Rejected: ${c.reason || "no reason recorded"}`, next: refusalNext(c.reason) });
  if (c.state === "filed" || c.state === "accepted") {
    const isRefund = f.route.startsWith("refund"), late = isRefund && c.state === "accepted" && days > rules.payDays[1];
    Object.assign(f, { standing: late ? "late" : "filed", deadline: null, actBy: null, estimated: false,
      next: late ? `Accepted ${days} days ago and not paid. Check your bank details with customs, then ask about claim ${c.reference || "number"}.` : c.state === "accepted" ? (isRefund ? `Accepted. Customs usually pays in about ${rules.payDays[0]} to ${rules.payDays[1]} days, so by about ${longDay(addDays(c.on, rules.payDays[1]))}.` : "Accepted. Record the payment when it arrives.") : "Filed. Record customs' answer when it comes." });
  }
  if (c.state === "paid") {
    const short = f.amountKind === "paid" ? f.amount - (c.paid ?? f.amount) : 0;
    Object.assign(f, { standing: short > 100 ? "late" : "paid", deadline: null, actBy: null, estimated: false, interest: 0, title: short > 100 ? "Paid less than you were owed" : "Paid", next: short > 100 ? `Customs paid ${money(c.paid!)} of ${money(f.amount)} before interest. Ask whether another correction or a customs bill was taken out.` : `Received ${money(c.paid ?? f.amount)} on ${longDay(c.on)}.` });
  }
}
