import { expect, test } from "vitest";
import { askOwner } from "@/product/finished";
import { db } from "@/server/db";
import { claimId, firstKey, newEntry, report, reportForm } from "./entry";
import { join, type Person, signUp } from "./helpers";

const today = () => new Date().toISOString().slice(0, 10);
const answer = (p: Person, key: string, state: string) => p.ok("POST", "/api/claims", { keys: [key], state, on: today(), reference: "", reason: "", ...(state === "paid" ? { paid: 200_000 } : {}) });
const entry = (p: Person) => db().prepare("select id, number from entry where workspace_id = ?").get(p.ws) as { id: string; number: string };
const lines = (p: Person, action: string) => db().prepare("select user_name, subject from audit where workspace_id = ? and action = ?").all(p.ws, action) as { user_name: string; subject: string }[];
async function refused(p: Person, url: string) { const res = await p.call("DELETE", url); expect(res.status).toBe(403); expect((await res.json()).error).toMatch(/Only an owner can [a-z ]+\. Ask person\d+\.$/); }

test("a member can delete an entry that has no answer yet, also when it was filed", async () => {
  const o = await signUp(), m = await join(o);
  await answer(m, await firstKey(m), "filed");
  await m.ok("DELETE", `/api/entries/${entry(o).id}`);
  expect(lines(o, "entry.deleted")).toHaveLength(1);
});

test("only an owner can delete an entry with an answer on record, also after the answer is taken back", async () => {
  const o = await signUp(), m = await join(o), key = await firstKey(m), url = `/api/entries/${entry(o).id}`;
  await answer(m, key, "paid");
  await refused(m, url);
  await m.ok("DELETE", `/api/claims/${claimId(o.ws)}`);
  expect(lines(o, "claim.removed")[0].user_name).toBe(m.email.split("@")[0]);
  await refused(m, url);
  await o.ok("DELETE", url);
  expect(lines(o, "entry.deleted")).toHaveLength(1);
});

test("only an owner can delete approved papers", async () => {
  const o = await signUp(), m = await join(o), key = await firstKey(m), { pack } = await m.ok("POST", "/api/packs", { keys: [key], title: "January", approvedBy: "Ana Sample", checked: true });
  await refused(m, `/api/packs/${pack.id}`);
  await o.ok("DELETE", `/api/packs/${pack.id}`);
  expect(lines(o, "pack.deleted")[0].subject).toBe("January");
});

test("a member can't undo a report when that would delete an entry with an answer on record", async () => {
  const o = await signUp(), m = await join(o), { report: r } = await m.ok("POST", "/api/reports", reportForm());
  await answer(m, (await m.ok("GET", "/api/ledger")).findings.find((f: { standing: string }) => f.standing === "act").key, "accepted");
  await refused(m, `/api/reports/${r.id}`);
  expect(entry(o)).toBeDefined();
  await o.ok("DELETE", `/api/reports/${r.id}`);
  expect(entry(o)).toBeUndefined();
});

test("Undo of a newer report doesn't make an answered entry open to delete again", async () => {
  const o = await signUp(), m = await join(o), e = newEntry();
  await m.ok("POST", "/api/entries", e);
  const { report: r } = await m.ok("POST", "/api/reports", reportForm(report([`${e.number},02/10/2026,1,9903.01.24,"$2,000.00",Extended,`])));
  await answer(m, (await m.ok("GET", "/api/ledger")).findings.find((f: { standing: string }) => f.standing === "act").key, "accepted");
  await m.ok("DELETE", `/api/reports/${r.id}`);
  await refused(m, `/api/entries/${entry(o).id}`);
});

test("the refusal names every owner", async () => {
  const o = await signUp(), two = await join(o, "owner"); await join(o);
  expect(askOwner({ id: o.ws })).toBe(`Only an owner can delete it. Ask ${o.email.split("@")[0]} or ${two.email.split("@")[0]}.`);
});
