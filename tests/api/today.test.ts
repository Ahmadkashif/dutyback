import { afterEach, expect, test, vi } from "vitest";
import { addDays } from "@/engine/dates";
import { db } from "@/server/db";
import { firstKey, newEntry, report, reportForm } from "./entry";
import { type Person, signUp } from "./helpers";

afterEach(() => { vi.useRealTimers(); });
const clock = (now: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
const zone = (p: Person, name: string) => p.ok("PUT", "/api/workspace/zone", { zone: name });

// At first the day in UTC is one ahead. The second is later than New York's midnight, and in the last one UTC is one behind.
test.each([["America/New_York", "2027-01-15T01:00:00Z", "2027-01-14"], ["America/Los_Angeles", "2027-01-15T06:00:00Z", "2027-01-14"], ["Asia/Tokyo", "2027-01-14T20:00:00Z", "2027-01-15"]])("%s: reports, claims and papers go by the day there", async (name, now, day) => {
  clock(now); const p = await signUp(); await zone(p, name);
  const load = (asOf: string) => p.post("/api/reports", reportForm(report(), { save: "1", asOf }));
  expect((await load(addDays(day, 1))).status).toBe(400); expect((await load(day)).status).toBe(200);

  const key = await firstKey(p), say = (on: string) => p.post("/api/claims", { keys: [key], state: "filed", on });
  const { pack } = await p.ok("POST", "/api/packs", { keys: [key], title: "January", approvedBy: "Pat Lee", checked: true }), made = () => db().prepare("select made_on from pack where id = ?").get(pack.id);
  expect(made()).toEqual({ made_on: day });
  expect((await say(addDays(day, 1))).status).toBe(400); expect((await say(day)).status).toBe(200);
  expect((await p.get("/api/ledger?as=xlsx")).headers.get("content-disposition")).toContain(`dutyback-ledger-${day}.xlsx`);

  await zone(p, name === "Asia/Tokyo" ? "America/New_York" : "Asia/Tokyo"); expect(made(), "a new zone moves no saved day").toEqual({ made_on: day });
  expect(db().prepare("select claim_on from claim where workspace_id = ?").all(p.ws)).toEqual([{ claim_on: day }]);
});

// 8:59 pm and 9 pm on January 14 in Los Angeles. At 9 pm it is January 15 in New York.
test("a deadline closes for a Pacific user when its day ends in New York, and the dates they write keep their own day", async () => {
  clock("2027-01-15T04:59:00Z"); const p = await signUp(); await zone(p, "America/Los_Angeles");
  const e = newEntry({ liquidation: "liquidated", liquidationDate: addDays("2027-01-14", -80) }); await p.ok("POST", "/api/entries", e);
  const find = async () => (await p.ok("GET", "/api/ledger")).findings.find((f: { key: string }) => f.key === `${e.number}:refund`);
  expect(await find(), "8:59 pm").toMatchObject({ route: "refund-now", standing: "act", deadline: "2027-01-14" });
  vi.setSystemTime(new Date("2027-01-15T05:00:00Z")); const after = await find(); expect(after.route, "9 pm").toBe("refund-old"); expect(after.deadline).not.toBe("2027-01-14");

  const claim = (on: string) => p.post("/api/claims", { keys: [after.key], state: "filed", on }); expect((await claim("2027-01-15")).status, "not in the future, by their own day").toBe(400);
  const { pack } = await p.ok("POST", "/api/packs", { keys: [after.key], title: "January", approvedBy: "Pat Lee", checked: true }); expect(db().prepare("select made_on from pack where id = ?").get(pack.id)).toEqual({ made_on: "2027-01-14" });
  expect((await claim("2027-01-14")).status).toBe(200);
});

test("east of New York a deadline closes when its day ends there", async () => {
  clock("2027-01-14T14:59:00Z"); const p = await signUp(); await zone(p, "Asia/Tokyo"); const e = newEntry({ liquidation: "liquidated", liquidationDate: addDays("2027-01-14", -80) }); await p.ok("POST", "/api/entries", e);
  const route = async () => (await p.ok("GET", "/api/ledger")).findings[0].route; expect(await route()).toBe("refund-now"); vi.setSystemTime(new Date("2027-01-14T15:00:00Z")); expect(await route(), "midnight in Tokyo").toBe("refund-old");
});
