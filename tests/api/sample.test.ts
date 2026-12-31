import { expect, test } from "vitest";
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
