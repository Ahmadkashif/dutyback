import { expect, test } from "vitest";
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

// What was in force, from the Federal Register: number, country, rate, first and last day of entry.
const inForce: [hts: string, country: string, rate: number, from: string, through: string][] = [
  ["9903.01.24", "CN", 20, "2025-03-04", "2025-11-09"], // 90 FR 11426
  ["9903.01.24", "CN", 10, "2025-11-10", "2026-02-23"], // 90 FR 50725, 91 FR 9437
  ["9903.01.25", "CN", 10, "2025-05-14", "2026-02-23"], // 90 FR 21831. Chinese goods paid far more from April 9 to May 13, 2025.
  ["9903.02.69", "VN", 20, "2025-08-07", "2026-02-23"], // 90 FR 37963
  ["9903.03.01", "VN", 10, "2026-02-24", "2026-07-23"], // 91 FR 9339
  ["9903.88.03", "CN", 25, "2019-05-10", "9999-12-31"], // 84 FR 20459
  ["9903.88.15", "CN", 7.5, "2020-02-14", "9999-12-31"], // 85 FR 3741
];
// The goods in the sample: the ordinary rate, and the China list they are on, if any (83 FR 47974, 84 FR 43304).
const goods: Record<string, [rate: number, list: string]> = {
  "9503.00.0073": [0, ""], "4202.92.0807": [7, "9903.88.03"], "9405.21.6010": [6, "9903.88.03"], "9403.99.5005": [0, "9903.88.03"],
  "6302.60.0020": [9.1, "9903.88.15"], "9401.69.6001": [0, ""], "6109.10.0012": [16.5, "9903.88.15"],
};

test.each(["2027-01-01", "2027-01-05", "2027-03-31", "2027-12-31"])("on %s every sample rate was in force on its entry date", (day) => {
  const wrong: string[] = [], lines = new Map<string, string[][]>();
  for (const r of sampleRows(day).slice(1)) lines.set(`${r[0]}:${r[4]}`, [...(lines.get(`${r[0]}:${r[4]}`) ?? []), r]);
  for (const rows of lines.values()) {
    const own = rows.find((r) => !r[5].startsWith("99"))!, [rate, list] = goods[own[5]] ?? [];
    for (const [number, entered, , , , hts, , , shown, country] of rows) {
      const ok = hts === own[5] ? shown === `${rate}%` : inForce.some(([h, c, n, from, through]) => h === hts && c === country && `${n}%` === shown && from <= entered && entered <= through) && (!hts.startsWith("9903.88") || hts === list);
      if (!ok) wrong.push(`${number} entered ${entered}: ${hts} at ${shown} on ${own[5]} from ${country}`);
    }
    const country = own[9], entered = own[1];
    if (country === "CN" && list && !rows.some((r) => r[5] === list)) wrong.push(`${own[0]}: ${list} is missing on ${own[5]}`);
    if (country === "CN" && entered <= "2026-02-23" && !rows.some((r) => r[5] === "9903.01.24")) wrong.push(`${own[0]}: 9903.01.24 is missing`);
  }
  expect(wrong).toEqual([]);
});
