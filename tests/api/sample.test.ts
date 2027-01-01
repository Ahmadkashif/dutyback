import { expect, test } from "vitest";
import { addYears } from "@/engine/dates";
import { importRows } from "@/engine/import";
import { buildLedger } from "@/engine/ledger";
import { rules } from "@/product/book";
import { sampleRows } from "@/product/seed";
import { db } from "@/server/db";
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
const later = ["2027-03-31", "2027-06-30", "2027-09-30", "2027-12-31"], days = ["2027-01-01", "2027-01-05", "2027-01-20", "2027-02-08"];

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

// Emergency tariffs ended on February 23, 2026, so these entries can't keep moving with today. From February 9, 2027 the first ones would close too late.
test.each(days)("on %s no sample entry closes, or stays open, more than a year after it was entered", (day) => {
  const wrong = sampleRows(day).slice(1).filter((r) => r[12] !== "Extended" && (r[13] || day) > addYears(r[1], 1)).map((r) => `${r[0]} entered ${r[1]}: ${r[12]} ${r[13]}`);
  expect([...new Set(wrong)]).toEqual([]);
});

test.each([...days, ...later])("on %s the sample shows an exclusion, a trade agreement claim, a wrong sum and the surcharge", (day) => {
  const { entries } = importRows(sampleRows(day), { asOf: day });
  const { findings } = buildLedger({ entries, profile: { importers: ["12-3456789"], corporation: true, bankReady: "unknown", ownLawsuit: false, exported: {} }, facts: {}, claims: [] }, day, rules);
  const other = findings.filter((f) => !f.route.startsWith("refund"));
  expect(other.map((f) => `${f.entry.slice(0, 10)} ${f.route} ${f.standing} ${f.amount / 100}`).sort()).toEqual(["8SP0004109 exclusion check 1600", "8SP0004110 agreement check 1452", "8SP0004111 correct check 875", "8SP0004112 surcharge decide 910"]);
  for (const f of other) expect(f.deadline! >= day, `${f.entry} ${f.route}`).toBe(true);
});
