/**
 * 42 made-up entries, each worked out by hand from rules/rules.json before the program was run on it. "Today" is December 31, 2026.
 * Rows are [tariff number, duty in dollars, line, origin]. `now` is the emergency duty that can be filed for today. `rest` is every item expected, as "route standing last-day amount".
 */
export const TODAY = "2026-12-31";
type Row = [hts: string, duty: number, line?: number, origin?: string];
export type Case = { what: string; entered: string; status: string; liquidated?: string; type?: string; importer?: string; rows: Row[]; protest?: true; drawback?: true; lawsuit?: true; now: number; rest: string[] };
const toy: Row = ["9503.00.0073", 0];
export const cases: Case[] = [
  // Recent and open entries
  { what: "liquidated yesterday", entered: "2026-02-20", status: "Liquidated", liquidated: "2026-12-30", rows: [["9903.01.24", 400], toy], now: 400, rest: ["refund-now act 2027-03-20 400"] },
  { what: "liquidated 80 days ago, last day today", entered: "2025-12-01", status: "Liquidated", liquidated: "2026-10-12", rows: [["9903.01.24", 900], toy], now: 900, rest: ["refund-now act 2026-12-31 900"] },
  { what: "liquidated 81 days ago", entered: "2025-12-01", status: "Liquidated", liquidated: "2026-10-11", rows: [["9903.01.24", 900], toy], now: 0, rest: ["refund-old decide 2027-04-09 900"] },
  { what: "two emergency tariffs on one line", entered: "2026-02-03", status: "Unliquidated", rows: [["9903.01.24", 2000], ["9903.01.25", 1000], toy], now: 3000, rest: ["refund-now act - 3000"] },
  { what: "country rate tariff", entered: "2026-02-03", status: "Extended", rows: [["9903.02.69", 760], ["9401.61.6011", 0, 1, "VN"]], now: 760, rest: ["refund-now act - 760"] },
  { what: "suspended for an antidumping case", entered: "2025-06-10", status: "Suspended", rows: [["9903.01.25", 610], ["9403.50.9045", 0]], now: 610, rest: ["refund-now act - 610"] },
  { what: "extended, over a year old", entered: "2025-05-05", status: "Extended", rows: [["9903.01.25", 55], toy], now: 55, rest: ["refund-now act - 55"] },
  { what: "last day tariffs were collected", entered: "2026-02-23", status: "Unliquidated", rows: [["9903.01.25", 310], toy], now: 310, rest: ["refund-now act - 310"] },
  { what: "two lines, only one with emergency tariff", entered: "2026-02-03", status: "Unliquidated", rows: [["9903.01.25", 120, 1], ["9503.00.0073", 0, 1], ["9506.62.4080", 88, 2]], now: 120, rest: ["refund-now act - 120"] },
  // Old entries
  { what: "liquidated 180 days ago, last day to protest", entered: "2025-09-01", status: "Liquidated", liquidated: "2026-07-04", rows: [["9903.01.24", 700], toy], now: 0, rest: ["refund-old decide 2026-12-31 700"] },
  { what: "liquidated 181 days ago", entered: "2025-09-01", status: "Liquidated", liquidated: "2026-07-03", rows: [["9903.01.24", 700], toy], now: 0, rest: ["refund-old wait - 700"] },
  { what: "first weeks of the tariff", entered: "2025-02-10", status: "Liquidated", liquidated: "2025-12-19", rows: [["9903.01.20", 1000], toy], now: 0, rest: ["refund-old wait - 1000"] },
  { what: "old entry with an open protest", entered: "2025-10-01", status: "Liquidated", liquidated: "2026-08-14", rows: [["9903.01.24", 640], toy], protest: true, now: 0, rest: ["refund-old wait - 640"] },
  { what: "old entry, importer has its own case", entered: "2025-04-01", status: "Liquidated", liquidated: "2026-02-13", rows: [["9903.01.24", 5000], toy], lawsuit: true, now: 0, rest: ["refund-own-case decide - 5000"] },
  // Blocked or unclear
  { what: "open protest on a recent entry", entered: "2026-01-05", status: "Liquidated", liquidated: "2026-11-13", rows: [["9903.01.24", 450], toy], protest: true, now: 0, rest: ["refund-now decide 2027-02-01 450"] },
  { what: "on a drawback claim", entered: "2026-01-05", status: "Extended", rows: [["9903.01.24", 450], toy], drawback: true, now: 0, rest: ["refund-check check - 450"] },
  { what: "warehouse entry", entered: "2026-01-20", status: "Unliquidated", type: "21", rows: [["9903.01.24", 450], toy], now: 0, rest: ["refund-check check - 450"] },
  { what: "temporary import bond", entered: "2026-01-20", status: "Unliquidated", type: "23", rows: [["9903.01.25", 40], toy], now: 0, rest: ["refund-check check - 40"] },
  { what: "courier was the importer", entered: "2026-01-20", status: "Unliquidated", importer: "98-7654321", rows: [["9903.01.24", 64], toy], now: 0, rest: ["refund-check check - 64"] },
  { what: "liquidated, but the date is missing", entered: "2025-11-20", status: "Liquidated", rows: [["9903.01.24", 80], toy], now: 0, rest: ["refund-check check - 80"] },
  { what: "report says open, but customs' year ran out on Dec 15", entered: "2025-12-15", status: "Unliquidated", rows: [["9903.01.24", 330], toy], now: 0, rest: ["refund-check check 2027-03-05 330"] },
  { what: "tariff on an entry after the end date", entered: "2026-03-02", status: "Unliquidated", rows: [["9903.01.25", 75], toy], now: 0, rest: ["refund-check check - 75"] },
  { what: "listed at zero, nothing was paid", entered: "2026-02-03", status: "Unliquidated", rows: [["9903.01.25", 0], ["6109.10.0012", 165, 1, "BD"]], now: 0, rest: [] },
  { what: "no special tariff at all", entered: "2026-05-11", status: "Unliquidated", rows: [["6109.10.0012", 165, 1, "BD"]], now: 0, rest: [] },
  // Other special tariffs that a spreadsheet can mix up
  { what: "steel tariff only", entered: "2025-08-04", status: "Liquidated", liquidated: "2026-06-19", rows: [["9903.81.90", 2500], ["7326.90.8688", 145]], now: 0, rest: [] },
  { what: "steel and emergency tariff together", entered: "2026-02-04", status: "Extended", rows: [["9903.81.90", 2500], ["9903.01.24", 800], ["7326.90.8688", 145]], now: 800, rest: ["refund-now act - 800"] },
  { what: "China tariff, not excluded, and emergency tariff", entered: "2026-02-04", status: "Extended", rows: [["9903.88.15", 75], ["9903.01.24", 200], ["4202.92.0807", 176]], now: 200, rest: ["refund-now act - 200"] },
  { what: "surcharge, not liquidated", entered: "2026-06-10", status: "Unliquidated", rows: [["9903.03.01", 300], toy], now: 0, rest: ["surcharge wait - 300"] },
  { what: "surcharge, liquidated", entered: "2026-03-10", status: "Liquidated", liquidated: "2026-12-01", rows: [["9903.03.01", 300], toy], now: 0, rest: ["surcharge decide 2027-05-30 300"] },
  // Exclusions. 9403.99.5005 is on the list for 9903.88.03 and .04.
  { what: "exclusion fits, entry open", entered: "2026-06-01", status: "Unliquidated", rows: [["9903.88.03", 1600], ["9403.99.5005", 0]], now: 0, rest: ["exclusion check 2027-03-27 1600"] },
  { what: "exclusion fits, liquidated", entered: "2025-10-20", status: "Liquidated", liquidated: "2026-09-04", rows: [["9903.88.03", 1600], ["9403.99.5005", 0]], now: 0, rest: ["exclusion check 2027-03-03 1600"] },
  { what: "exclusion was already used", entered: "2026-06-01", status: "Unliquidated", rows: [["9903.88.03", 0], ["9903.88.69", 0], ["9403.99.5005", 0]], now: 0, rest: [] },
  { what: "right goods, wrong China list", entered: "2026-06-01", status: "Unliquidated", rows: [["9903.88.15", 480], ["9403.99.5005", 0]], now: 0, rest: [] },
  { what: "exclusion and emergency tariff on one entry", entered: "2026-02-12", status: "Extended", rows: [["9903.88.03", 1000], ["9903.01.24", 800], ["9403.99.5005", 0]], now: 800, rest: ["refund-now act - 800", "exclusion check - 1000"] },
  { what: "exclusion fits, with the forced-labor tariff on top", entered: "2026-08-03", status: "Unliquidated", rows: [["9903.05.31", 800], ["9903.88.03", 1600], ["9403.99.5005", 0]], now: 0, rest: ["exclusion check 2027-05-29 1600"] },
  // Trade agreements
  { what: "Mexican shirts, within a year", entered: "2026-02-27", status: "Unliquidated", rows: [["6109.10.0012", 165, 1, "MX"]], now: 0, rest: ["agreement check 2027-02-27 165"] },
  { what: "Mexican shirts with the forced-labor tariff, only ordinary duty counted", entered: "2026-08-20", status: "Unliquidated", rows: [["9903.05.55", 100], ["6109.10.0012", 165, 1, "MX"]], now: 0, rest: ["agreement check 2027-08-20 165"] },
  { what: "Mexican shirts, a year and a day ago", entered: "2025-12-30", status: "Extended", rows: [["6109.10.0012", 165, 1, "MX"]], now: 0, rest: ["agreement closed - 165"] },
  { what: "Korean goods with emergency tariff", entered: "2026-01-26", status: "Extended", rows: [["9903.02.56", 150], ["8516.60.4070", 40, 1, "KR"]], now: 150, rest: ["refund-now act - 150", "agreement check 2027-01-26 40"] },
  { what: "Australian goods, no late claim in the law", entered: "2026-05-04", status: "Unliquidated", rows: [["6109.10.0012", 165, 1, "AU"]], now: 0, rest: [] },
  { what: "Canadian goods that paid no ordinary duty", entered: "2026-05-04", status: "Unliquidated", rows: [["9503.00.0073", 0, 1, "CA"]], now: 0, rest: [] },
  { what: "scheduled date already passed", entered: "2026-02-06", status: "Set for liquidation", liquidated: "2026-12-18", rows: [["9903.01.24", 210], toy], now: 0, rest: ["refund-check check 2027-03-08 210"] },
];
