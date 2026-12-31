import { calendar, ledgerXlsx } from "@/engine/packet";
import { openBook, rules } from "@/product/book";
import { api, download } from "@/server/api";

/** The whole ledger as data, a spreadsheet or calendar dates. */
export const GET = api(({ ws, req }) => {
  const book = openBook(ws.data);
  switch (new URL(req.url).searchParams.get("as")) {
    case "xlsx": return download(ledgerXlsx(book.items, book.entries, rules), `dutyback-ledger-${book.today}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    case "ics": return download(calendar(book.items.filter((i) => !["filed", "paid", "closed"].includes(i.finding.standing)), book.today), "dutyback-dates.ics", "text/calendar; charset=utf-8");
    default: return { findings: book.findings, totals: book.totals };
  }
});
