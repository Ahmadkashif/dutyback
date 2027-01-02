import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { addDays, addYears } from "@/engine/dates";
import { importRows } from "@/engine/import";
import { buildLedger } from "@/engine/ledger";
import { beforeClaims, openBook, rules } from "@/product/book";
import { olderReport, sampleCsv, sampleRows } from "@/product/seed";
import { db } from "@/server/db";
import { scoped } from "@/server/scoped";
import { Browser, signUp } from "./helpers";

test("the sample has finished papers, files and a history to open", async () => {
  const s = new Browser();
  await s.ok("POST", "/api/sample");
  const packs = db().prepare("select id, title, items, made_on from pack order by made_on").all() as { id: string; title: string; items: string; made_on: string }[];
  expect(packs.map((p) => p.title)).toEqual(["First two refund claims", "Refund claims to send now"]);
  expect(JSON.parse(packs[0].items)).toHaveLength(2);
  expect(JSON.parse(packs[1].items).length).toBeGreaterThanOrEqual(3); // one more in months when an open entry has just been liquidated
  for (const p of packs) {
    const csv = await (await s.get(`/api/packs/${p.id}?as=csv`)).text();
    expect(csv.match(/8SP\d{8}/g)).toHaveLength(JSON.parse(p.items).length);
    expect(Buffer.from(await (await s.get(`/api/packs/${p.id}?as=pdf`)).arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  // One of the filed entries is paid, the other is late.
  const { entries } = await s.ok("GET", "/api/entries");
  expect(entries).toHaveLength(15);
  expect(db().prepare("select state from claim order by state").all()).toEqual([{ state: "accepted" }, { state: "paid" }]);
  const files = db().prepare("select id, name from file order by name").all() as { id: string; name: string }[];
  expect(files.map((f) => f.name)).toEqual(["es003-all-entries.csv", "es003-first-two-entries.csv"]);
  for (const f of files) expect((await s.get(`/api/files/${f.id}`)).status).toBe(200);
  expect(db().prepare("select count(*) n from audit").get()).toEqual({ n: 7 });
});

test("nothing can be opened by a share link", async () => {
  const p = await signUp();
  for (const kind of ["pack", "entry", "file"]) expect((await p.post("/api/shares", { kind, id: "x", do: "make" })).status).toBe(400);
});

// Every special tariff on the goods in the sample from May 14, 2025, from the Federal Register: number, country, rate, first and last day of entry.
const inForce: [hts: string, country: string, rate: number, from: string, through: string][] = [
  ["9903.01.24", "CN", 20, "2025-03-04", "2025-11-09"], // 90 FR 11426
  ["9903.01.24", "CN", 10, "2025-11-10", "2026-02-23"], // 90 FR 50725, 91 FR 9437
  ["9903.01.25", "CN", 10, "2025-05-14", "2026-02-23"], // 90 FR 21831
  ["9903.01.01", "MX", 25, "2025-03-04", "2026-02-23"], // 90 FR 11429
  ["9903.01.25", "VN", 10, "2025-04-10", "2025-08-06"], // 90 FR 15625
  ["9903.02.69", "VN", 20, "2025-08-07", "2026-02-23"], // 90 FR 37963
  ...["CN", "MX", "VN"].map((c): [string, string, number, string, string] => ["9903.03.01", c, 10, "2026-02-24", "2026-07-23"]), // 91 FR 9339
  // 91 FR 47318, pages 47338, 47342 and 47347
  ["9903.05.31", "CN", 12.5, "2026-07-24", "9999-12-31"], ["9903.05.55", "MX", 10, "2026-07-24", "9999-12-31"], ["9903.05.84", "VN", 12.5, "2026-07-24", "9999-12-31"],
  ["9903.88.03", "CN", 25, "2019-05-10", "9999-12-31"], // 84 FR 20459
  ["9903.88.15", "CN", 7.5, "2020-02-14", "9999-12-31"], // 85 FR 3741
];
// The goods in the sample: the ordinary rate, and the China list they are on, if any (83 FR 47974, 84 FR 43304).
const goods: Record<string, [rate: number, list: string]> = {
  "9503.00.0073": [0, ""], "4202.92.0807": [7, "9903.88.03"], "9405.21.6010": [6, "9903.88.03"], "9403.99.5005": [0, "9903.88.03"],
  "6302.60.0020": [9.1, "9903.88.15"], "9401.69.6001": [0, ""], "6109.10.0012": [16.5, "9903.88.15"],
};
const later = ["2027-03-31", "2027-06-30", "2027-09-30", "2027-12-31", "2028-03-28", "2028-03-29", "2028-03-30", "2028-07-04", "2029-01-15", "2029-11-30"], days = ["2027-01-01", "2027-01-05", "2027-01-20", "2027-02-08"];

test.each([...days, ...later])("on %s every sample line has each duty that was in force on its entry date, and no other", (day) => {
  const lines = new Map<string, string[][]>();
  for (const r of sampleRows(day).slice(1)) lines.set(`${r[0]}:${r[4]}`, [...(lines.get(`${r[0]}:${r[4]}`) ?? []), r]);
  const shown: string[] = [], due: string[] = [];
  for (const [line, rows] of lines) {
    const own = rows.find((r) => !r[5].startsWith("99"))!, [rate, list] = goods[own[5]], entered = own[1], name = `${line} entered ${entered} from ${own[9]}`;
    expect(entered >= "2025-05-14" && entered <= day, `${name}: the table starts on May 14, 2025`).toBe(true);
    const special = inForce.filter(([hts, country, , from, through]) => country === own[9] && from <= entered && entered <= through && (!hts.startsWith("9903.88") || hts === list));
    shown.push(...rows.map((r) => `${name}: ${r[5]} at ${r[8]}`).sort());
    due.push(...[...special.map(([hts, , n]) => `${name}: ${hts} at ${n}%`), `${name}: ${own[5]} at ${rate}%`].sort());
  }
  expect(shown).toEqual(due);
});

// Customs has a year to close an entry. It can extend that, to four years after entry at most. Emergency tariffs ended on February 23, 2026, so those entries get older than a year.
const NOTE = "Customs extended this entry before it closed it.", turning = ["2027-02-09", "2027-02-18", "2027-03-13", "2027-03-14", "2027-04-22", "2027-05-18", "2027-06-04"];
test.each([...days, ...turning, ...later])("on %s a sample entry closes after more than a year only if an older report says Extended", (day) => {
  const o = olderReport(day), before = new Map(o.rows.slice(1).map((r) => [r[0], { status: r[12], asOf: addDays(day, -o.ago), entered: r[1] }]));
  const wrong: string[] = [], long = new Set<string>();
  for (const r of sampleRows(day).slice(1)) {
    const end = r[13] || day;
    if (end > addYears(r[1], 4)) wrong.push(`${r[0]} after four years`);
    if (r[12] === "Extended" || end <= addYears(r[1], 1)) continue;
    long.add(r[0]);
    const was = before.get(r[0]);
    if (r[12] !== "Liquidated" || was?.status !== "Extended" || was.asOf >= r[13] || was.asOf <= r[1]) wrong.push(`${r[0]} entered ${r[1]}: ${r[12]} ${r[13]}, before: ${was?.status} on ${was?.asOf}`);
  }
  expect([...new Set(wrong)]).toEqual([]);
  // No entry is called extended without need, and none stays open for more than a year.
  expect([...before].filter(([, x]) => x.status === "Extended").map(([n]) => n).sort()).toEqual([...long].sort());
  // Most refund entries closed within their year, as they do at a real importer.
  const closed = new Set(sampleRows(day).slice(1).filter((r) => r[12] === "Liquidated").map((r) => r[0]));
  expect(long.size).toBeLessThanOrEqual(Math.ceil(closed.size / 2) + 1);
  for (const [n, x] of before) expect(x.status === "Extended" || x.asOf <= addYears(x.entered, 1), n).toBe(true);
});
test.each([...days, "2026-12-31"])("on %s the older report still has two entries and no extension", (day) => {
  const o = olderReport(day);
  expect([o.ago, o.name, new Set(o.rows.slice(1).map((r) => `${r[0]} ${r[12]}`)).size, o.rows.some((r) => r[12] === "Extended")]).toEqual([106, "es003-first-two-entries.csv", 2, false]);
});

describe("a sample workspace opened later in 2027", () => {
  afterEach(() => void vi.useRealTimers());
  test.each([["2027-02-08", 0], ["2027-02-09", 1], ["2027-03-14", 5], ["2028-09-01", 7]])("on %s has the note on %i entries", async (day, noted) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${day}T17:00:00Z`) });
    db().exec("delete from entry; delete from report; delete from pack; delete from claim");
    await new Browser().ok("POST", "/api/sample");
    const rows = db().prepare("select number, entry_date, liquidation, liquidation_date, note from entry").all() as { number: string; entry_date: string; liquidation: string; liquidation_date: string | null; note: string }[];
    expect(rows).toHaveLength(15);
    const long = rows.filter((r) => r.liquidation === "liquidated" && r.liquidation_date! > addYears(r.entry_date, 1));
    expect(long).toHaveLength(noted);
    for (const r of rows) expect(r.note, r.number).toBe(long.includes(r) ? NOTE : "");
    expect(db().prepare("select count(*) n from report").get()).toEqual({ n: 2 });
    const first = db().prepare("select items from pack order by made_on").get() as { items: string };
    expect(JSON.parse(first.items).map((i: { entry: { number: string } }) => i.entry.number).sort()).toEqual(["8SP00041148", "8SP00041155"]);
  });
});

test.each([...days, ...later])("on %s the sample shows an exclusion, a trade agreement claim, a wrong sum and the surcharge", (day) => {
  const { entries } = importRows(sampleRows(day), { asOf: day });
  const { findings } = buildLedger({ entries, profile: { importers: ["12-3456789"], corporation: true, bankReady: "unknown", ownLawsuit: false, exported: {} }, facts: {}, claims: [] }, day, rules);
  const other = findings.filter((f) => !f.route.startsWith("refund"));
  expect(other.map((f) => `${f.entry.slice(0, 10)} ${f.route} ${f.standing} ${f.amount / 100}`).sort()).toEqual(["8SP0004109 exclusion check 1600", "8SP0004110 agreement check 1452", "8SP0004111 correct check 875", "8SP0004112 surcharge decide 910"]);
  for (const f of other) expect(f.deadline! >= day, `${f.entry} ${f.route}`).toBe(true);
});

// The trains, the puzzles and the lamps keep their dates, whatever the day is. What is not held open turns into an old entry, as at a real importer.
test.each([...days, ...turning, ...later])("on %s the sample has money to file now with a closing date, an old entry and money to decide on", (day) => {
  const { entries } = importRows(sampleRows(day), { asOf: day });
  const { findings, totals } = buildLedger({ entries, profile: { importers: ["12-3456789"], corporation: true, bankReady: "unknown", ownLawsuit: false, exported: {} }, facts: {}, claims: [] }, day, rules);
  expect(totals.paidDuty.emergency).toBe(3_214_400);
  expect(findings.filter((f) => f.standing === "act" && f.actBy).length).toBeGreaterThanOrEqual(5);
  expect(findings.find((f) => f.entry === "8SP00041017")).toMatchObject({ amount: 429_000, standing: "act", deadline: addDays(day, 6) });
  expect(findings.some((f) => f.route === "refund-old")).toBe(true);
  expect(findings.some((f) => f.standing === "decide")).toBe(true);
});

describe("the sample beside a new account with the same report", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-05T17:00:00Z") }));
  afterEach(() => void vi.useRealTimers());
  test("the new account is asked whose number it is, and then the sample's own sentence gives its sums", async () => {
    const p = await signUp();
    const form = new FormData(); form.set("asOf", "2027-01-05"); form.set("save", "1"); form.set("file", new File([sampleCsv("2027-01-05")], "es-003.csv"));
    await p.ok("POST", "/api/reports", form);
    const book = () => openBook({ id: p.ws, data: scoped(p.ws) });
    expect(book()).toMatchObject({ ask: true, totals: { fileNow: 0, nextDate: "2027-01-11" }, importers: [{ number: "12-3456789", entries: 14 }, { number: "98-7654321", entries: 1 }] });
    await p.ok("PUT", "/api/profile", { importers: ["12-3456789"], corporation: true, bankReady: "unknown", ownLawsuit: false, exported: {} });
    expect(book()).toMatchObject({ ask: false, totals: { fileNow: 2_099_300 } });
    expect(beforeClaims(book())).toBeNull();

    const s = new Browser();
    const made = await s.ok("POST", "/api/sample"), id = made.ws ?? made.id ?? (db().prepare("select id from organization order by rowid desc limit 1").get() as { id: string }).id;
    const sample = openBook({ id, data: scoped(id) });
    expect(sample.totals.fileNow).toBe(1_568_300);
    expect(beforeClaims(sample)).toEqual({ fileNow: 2_099_300, claimed: 2, left: 5 });
  });
});
