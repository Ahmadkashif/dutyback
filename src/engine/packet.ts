import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";
import { authority, authorityName, dots, dutyByAuthority } from "./classify.ts";
import type { Day } from "./dates.ts";
import { longDay, money, shortDay, showEntry } from "./format.ts";
import { fact, type Rules } from "./rules.ts";
import type { Authority, Entry, Finding } from "./types.ts";
import { type Cell, writeXlsx } from "./table.ts";

export type PackItem = { finding: Finding; entry: Entry };
export type Pack = { title: string; importer: string; importerNumbers: string[]; approvedBy: string; madeOn: Day; items: PackItem[]; sample?: boolean };

const day = (d: Day | null) => (d ? `${shortDay(d)}, ${d.slice(0, 4)}` : "");
const isRefund = (f: Finding) => f.route.startsWith("refund");
/** Only approved refunds that customs accepts today go in its file. */
export const inFile = (i: PackItem) => isRefund(i.finding) && i.finding.standing === "act";
export const filerOf = (number: string) => number.slice(0, 3);
export const totalOf = (items: PackItem[], kind: Finding["amountKind"]) => items.reduce((n, i) => n + (i.finding.amountKind === kind ? i.finding.amount : 0), 0);

const swaps: Record<string, string> = { "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u00a0": " " };
/** The PDF's built-in fonts hold western letters only. Accents are dropped and anything else becomes a question mark. */
const safe = (s: string) => [...s.normalize("NFC")].map((c) => (swaps[c] ?? (c.charCodeAt(0) < 32 ? " " : c.codePointAt(0)! < 256 ? c : (() => { const b = c.normalize("NFD")[0]; return b.codePointAt(0)! < 256 ? b : "?"; })()))).join("");

/** The papers a broker or lawyer needs: a letter, the entry list, and a worksheet for each entry where a protest is on the table. */
export async function packetPdf(pack: Pack, rules: Rules): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(pack.title)); doc.setProducer("Dutyback"); doc.setCreator("Dutyback"); doc.setLanguage("en-US");
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 54, ink = rgb(0.06, 0.2, 0.17), red = rgb(0.64, 0.07, 0.17), faint = rgb(0.75, 0.79, 0.77);
  let page!: PDFPage, y = 0;
  const add = () => { page = doc.addPage([W, H]); y = H - M; };
  const room = (h: number) => { if (y - h < M + 14) add(); };
  const wrap = (s: string, f: PDFFont, size: number, width: number) => {
    const out: string[] = [];
    for (const para of safe(s).split("\n")) {
      let line = "";
      for (let word of para.split(/\s+/)) {
        while (f.widthOfTextAtSize(word, size) > width) { let n = word.length; while (n > 1 && f.widthOfTextAtSize(word.slice(0, n), size) > width) n--; if (line) { out.push(line); line = ""; } out.push(word.slice(0, n)); word = word.slice(n); }
        const next = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(next, size) > width) { out.push(line); line = word; } else line = next;
      }
      out.push(line);
    }
    return out;
  };
  const text = (s: string, { size = 10.5, f = font, color = ink, gap = 5, x = M, width = W - 2 * M } = {}) => {
    for (const l of wrap(s, f, size, width)) { room(size * 1.4); y -= size * 1.4; page.drawText(l, { x, y: y + size * 0.3, size, font: f, color }); }
    y -= gap;
  };
  const heading = (s: string) => { room(48); y -= 8; text(s, { size: 13, f: bold, gap: 4 }); };
  const table = (heads: string[], widths: number[], rows: string[][], right: number[] = []) => {
    const size = 8.5, line = (cells: string[], f: PDFFont) => {
      const parts = cells.map((c, i) => wrap(c, f, size, widths[i] - 8)), h = Math.max(...parts.map((p) => p.length)) * size * 1.35 + 6;
      const before = page; room(h); if (page !== before && f !== bold) line(heads, bold);
      let x = M;
      parts.forEach((p, i) => { p.forEach((t, k) => page.drawText(t, { x: right.includes(i) ? x + widths[i] - 8 - f.widthOfTextAtSize(t, size) : x, y: y - 10 - k * size * 1.35, size, font: f, color: ink })); x += widths[i]; });
      y -= h; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: faint });
    };
    room(40); line(heads, bold); rows.forEach((r) => line(r, font)); y -= 10;
  };

  const file = pack.items.filter(inFile), rest = pack.items.filter((i) => !inFile(i)), protests = pack.items.filter((i) => i.finding.deadline && /protest/i.test(`${i.finding.next} ${i.finding.title}`) && i.entry.liquidationDate);
  const filers = [...new Set(file.map((i) => filerOf(i.entry.number)))];
  add();
  if (pack.sample) text("SAMPLE. Made-up entries. Do not file.", { f: bold, color: red });
  text(pack.importer, { size: 17, f: bold, gap: 2 });
  if (pack.importerNumbers.length) text(`Importer of record number: ${pack.importerNumbers.join(", ")}`, { gap: 2 });
  text(longDay(pack.madeOn), { gap: 14 });
  text("To our customs broker", { f: bold });
  text(`Please review the ${pack.items.length === 1 ? "entry" : `${new Set(pack.items.map((i) => i.entry.number)).size} entries`} below. ${pack.approvedBy} checked the list for us on ${longDay(pack.madeOn)}. This is our request, not a filing. Please confirm each item against your own records before you file, and tell us what customs answers.`);
  if (file.length) {
    text(`1. Emergency tariff refund. Please file a refund declaration in ACE for ${file.length} ${file.length === 1 ? "entry" : "entries"}, with ${money(totalOf(file, "paid"))} of emergency tariffs paid. The entry number file comes with this letter.`);
    if (filers.length > 1) text(`These entries were filed under ${filers.length} filer codes (${filers.join(", ")}). A broker can only file for its own code, so please file only yours.`);
  }
  if (rest.length) text(`${file.length ? "2" : "1"}. Other items. Please advise on the ${rest.length} ${rest.length === 1 ? "item" : "items"} listed under "To check or decide". Amounts marked "up to" are the most it could be.`);
  text("Before you file, please check that:", { f: bold, gap: 2 });
  for (const s of ["our bank details are set up with customs for electronic refunds", "no entry has an open protest or is on a drawback claim", "any other mistake on these entries is corrected first, because an accepted declaration can hold up corrections"]) text(`-  ${s}`, { gap: 1, x: M + 10, width: W - 2 * M - 10 });
  y -= 10;
  text(`Approved by: ${pack.approvedBy}`, { gap: 2 });
  text("Signature: ______________________________    Date: ________________", { gap: 10 });

  if (file.length) {
    heading("Refund declaration: entries to file now");
    table(["Entry", "Entry date", "Status", "Emergency tariff paid", "File by"], [105, 80, 135, 110, 74],
      file.map(({ entry: e, finding: f }) => [showEntry(e.number), day(e.entryDate), e.liquidation === "liquidated" ? `Liquidated ${day(e.liquidationDate)}` : { open: "Not liquidated", extended: "Extended", suspended: "Suspended", unknown: "Not known" }[e.liquidation], money(f.amount), day(f.actBy) || "Soon"]), [3]);
    text(`Total ${money(totalOf(file, "paid"))}. Interest is added by customs.`, { f: bold });
  }
  if (rest.length) {
    heading("To check or decide");
    table(["Entry", "What", "Amount", "Last day", "What we ask"], [90, 120, 84, 66, 144],
      rest.map(({ entry: e, finding: f }) => [showEntry(e.number), f.title + (f.lines.length ? ` (line ${f.lines.join(", ")})` : ""), `${f.amountKind === "upto" ? "up to " : ""}${money(f.amount)}`, f.deadline ? `${day(f.actBy)}${f.estimated ? " (estimate)" : ""}` : "none known", f.next]), [2]);
  }
  for (const { entry: e, finding: f } of protests) {
    add();
    text(`Protest worksheet: entry ${showEntry(e.number)}`, { size: 14, f: bold });
    text(`Last day to file: ${longDay(f.deadline)}. This sheet gathers the facts a protest needs. It is not a protest. A broker or trade lawyer must decide whether to file one.`, { color: red });
    const goods = [...new Set(e.rows.filter((r) => !r.hts.startsWith("99")).map((r) => `${dots(r.hts)}${r.description ? ` ${r.description}` : ""}`))].join("; ");
    table(["What the rule asks for", "What we have"], [190, 314], [
      ["Importer's name and address", `${pack.importer}\nAddress: ______________________________`], ["Importer number", e.importer ?? "________________"],
      ["Entry number and date", `${showEntry(e.number)}, ${longDay(e.entryDate)}`], ["Liquidation date", longDay(e.liquidationDate)], ["Goods", goods || "________________"],
      ["Decision objected to", `${f.title}. Amount ${f.amountKind === "upto" ? "up to " : ""}${money(f.amount)}.`], ["Reason for the objection", "For your broker or lawyer to write: ______________________________"],
      ["Earlier protest on the same issue", "Yes / No. Number: ________________"], ["Drawback", "Confirm that no drawback claim covers these goods, or say which does: ________________"],
    ]);
    table(["Duty paid under", "Amount"], [390, 114], (Object.entries(dutyByAuthority(e, rules)) as [Authority, number][]).filter(([, n]) => n > 0).map(([a, n]) => [authorityName[a], money(n)]), [1]);
    const src = fact("protest_contents"); text(`Source: ${src.source.title}, ${src.source.url}`, { size: 8 });
  }
  heading("Where the rules come from");
  const sources = new Map<string, { title: string; url: string; checked: Day; labels: string[] }>();
  for (const id of new Set(pack.items.flatMap((i) => i.finding.rules))) {
    const { source, label, checked, kind } = fact(id), at = sources.get(source.url) ?? { ...source, checked, labels: [] };
    at.labels.push(label + (kind === "second-hand" ? " (second-hand, please confirm)" : "")); sources.set(source.url, at);
  }
  for (const { title, url, checked, labels } of sources.values()) { text(title, { size: 8, f: bold, gap: 0 }); text(`${url}, checked ${day(checked)}`, { size: 8, gap: 0 }); text(labels.join(". ") + ".", { size: 8, gap: 5 }); }
  doc.getPages().forEach((p, i, all) => p.drawText(safe(`${pack.importer.slice(0, 60)}   ${day(pack.madeOn)}   Page ${i + 1} of ${all.length}`), { x: M, y: 32, size: 8, font, color: ink }));
  return (await doc.save()) as Uint8Array<ArrayBuffer>;
}

export function ledgerXlsx(items: PackItem[], entries: Entry[], rules: Rules) {
  const c = (n: number): Cell => n / 100;
  return writeXlsx([
    { name: "What is owed", widths: [16, 13, 40, 14, 18, 15, 60, 30, 13], rows: [["Entry number", "Act by", "What", "Amount", "Kind", "Interest to date", "What to do next", "Who", "Standing"], ...items.map(({ finding: f, entry: e }): Cell[] => [showEntry(e.number), f.actBy, f.title, c(f.amount), f.amountKind === "paid" ? "Duty paid" : "Up to", c(f.interest), f.next, f.who, f.standing])] },
    { name: "Entries", widths: [16, 13, 14, 14, 16], rows: [["Entry number", "Entry date", "Status", "Liquidation date", "Importer number"], ...entries.map((e): Cell[] => [showEntry(e.number), e.entryDate, e.liquidation, e.liquidationDate, e.importer])] },
    { name: "Tariff lines", widths: [16, 8, 16, 38, 14, 14, 9], rows: [["Entry number", "Line", "Tariff number", "Law", "Duty paid", "Goods value", "Origin"], ...entries.flatMap((e) => e.rows.map((r): Cell[] => [showEntry(e.number), r.line, dots(r.hts), authorityName[authority(r.hts, rules)], c(r.duty), r.value === null ? null : c(r.value), r.origin]))] },
  ]);
}

const icsText = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
const fold = (l: string) => l.replace(/(.{60})(?=.)/gu, "$1\r\n ");
/** One all-day event for each date, with a reminder a week ahead. */
export function calendar(items: PackItem[], stamp: Day): string {
  const byDay = new Map<string, PackItem[]>();
  for (const i of items) if (i.finding.actBy) { const k = `${i.finding.actBy}|${i.finding.title}`; byDay.set(k, [...(byDay.get(k) ?? []), i]); }
  const plain = (d: Day) => d.replaceAll("-", "");
  const events = [...byDay].map(([k, list]) => {
    const [day, title] = k.split("|"), n = list.length;
    return ["BEGIN:VEVENT", `UID:${plain(day)}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@dutyback`, `DTSTAMP:${plain(stamp)}T000000Z`, `DTSTART;VALUE=DATE:${plain(day)}`,
      `SUMMARY:${icsText(`Act by today: ${title} (${n} ${n === 1 ? "entry" : "entries"})`)}`, `DESCRIPTION:${icsText(`${list[0].finding.next}\nEntries: ${list.slice(0, 50).map((i) => showEntry(i.entry.number)).join(", ")}${n > 50 ? ` and ${n - 50} more` : ""}`)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Customs deadline in 7 days", "TRIGGER:-P7D", "END:VALARM", "END:VEVENT"].map(fold).join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dutyback//Dates//EN", ...events, "END:VCALENDAR", ""].join("\r\n");
}
