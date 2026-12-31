import { readFileSync } from "node:fs";
import Stripe from "stripe";
import { afterEach, expect, test } from "vitest";
import { db } from "@/server/db";
import { saveFile } from "@/server/files";
import { standing, stripe, stripeWebhook } from "@/server/plans";
import { newEntry } from "./entry";
import { signUp, upload } from "./helpers";

const keys = { STRIPE_SECRET_KEY: "sk_test_made_up", STRIPE_WEBHOOK_SECRET: "whsec_made_up", STRIPE_PRICE_IMPORTER: "price_solo", STRIPE_PRICE_BUSY: "price_team" };
const billing = () => Object.assign(process.env, keys);
afterEach(() => { for (const k of Object.keys(keys)) delete process.env[k]; });
const end = (ws: string) => db().prepare("update workspace set trial_ends_at = '2020-01-01' where id = ?").run(ws);

let n = 0;
/** A signed event, as Stripe would send it. `now` is what Stripe says when asked. */
async function event(ws: string, now: { id?: string; status: string; price?: string }, id = `evt_${++n}`) {
  const sub = { id: now.id ?? "sub_1", status: now.status, customer: `cus_${ws}`, metadata: { workspace: ws }, items: { data: [{ price: { id: now.price ?? "price_team" } }] } };
  const body = JSON.stringify({ id, object: "event", type: "customer.subscription.updated", data: { object: sub } });
  const signature = await new Stripe(keys.STRIPE_SECRET_KEY).webhooks.generateTestHeaderStringAsync({ payload: body, secret: keys.STRIPE_WEBHOOK_SECRET });
  await stripeWebhook(body, signature, async () => sub as unknown as Stripe.Response<Stripe.Subscription>);
}

test("without Stripe keys the trial goes on and nothing can be bought", async () => {
  const p = await signUp();
  end(p.ws);
  expect(standing(p.ws)).toMatchObject({ state: "trial", canWrite: true, billing: false });
  expect((await p.post("/api/billing/checkout", { plan: "importer" })).status).toBe(409);
});

test("after the trial you can read and export but not change", async () => {
  billing();
  const p = await signUp();
  await p.ok("POST", "/api/entries", newEntry());
  end(p.ws);
  expect((await p.post("/api/entries", newEntry())).status).toBe(402);
  expect((await p.ok("GET", "/api/entries")).entries).toHaveLength(1);
  expect((await p.get("/api/workspace/export")).status).toBe(200);
});

test("a paid plan starts, changes and ends with Stripe's events", async () => {
  billing();
  const p = await signUp();
  end(p.ws);
  await event(p.ws, { status: "active", price: "price_solo" });
  expect(standing(p.ws)).toMatchObject({ state: "paid", plan: { id: "importer" } });
  await event(p.ws, { status: "active", price: "price_team" });
  expect(standing(p.ws).plan.id).toBe("busy");
  await event(p.ws, { id: "sub_older", status: "canceled" });
  expect(standing(p.ws).state).toBe("paid");
  await event(p.ws, { status: "canceled" });
  expect(standing(p.ws).state).toBe("ended");
  db().prepare("update workspace set stripe_subscription = null where id = ?").run(p.ws);
});

test("an unsigned event is refused and a repeated one does nothing", async () => {
  billing();
  const p = await signUp();
  expect((await p.post("/api/billing/webhook", { id: "evt_fake", type: "customer.subscription.updated" })).status).toBe(400);
  await event(p.ws, { status: "active" }, "evt_same");
  await event(p.ws, { status: "canceled" }, "evt_same");
  expect(standing(p.ws).state).toBe("paid");
});

test("plan limits hold for members, storage and the product's own things", async () => {
  const p = await signUp();
  const add = db().prepare("insert into entry (id, workspace_id, number, liquidation, as_of, rows) values (?, ?, hex(randomblob(6)), 'open', '2026-01-01', '[]')");
  for (let i = 0; i < 100; i++) add.run(`n${i}`, p.ws);
  expect((await p.post("/api/entries", newEntry())).status).toBe(402);
  for (let i = 0; i < 2; i++) await p.ok("POST", "/api/auth/organization/invite-member", { email: `many${i}@example.com`, role: "member" });
  const res = await p.post("/api/auth/organization/invite-member", { email: "many5@example.com", role: "member" });
  expect([res.status, (await res.json()).message]).toEqual([403, expect.stringContaining("allows 3 members")]);
  const f = await saveFile(p.ws, null, { name: "a.csv", bytes: Buffer.from("a,b") });
  db().prepare("update file set bytes = 50000000 where id = ?").run(f.id);
  expect((await p.post("/api/files", upload("b.csv", "a,b"))).status).toBe(402);
});

test("no usage data goes to Stripe or to the makers of Next.js", () => {
  billing();
  // The library turns its timings and its computer id off with this one switch, which is on unless told otherwise.
  const on = (s: Stripe) => (s as unknown as { getTelemetryEnabled(): boolean }).getTelemetryEnabled();
  expect([on(new Stripe("sk_test_made_up")), on(stripe())]).toEqual([true, false]);
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
  const next = Object.values(scripts).filter((s) => /\bnext (dev|build|start|typegen)\b/.test(s));
  expect(next.length).toBeGreaterThanOrEqual(4);
  for (const s of next) expect(s).toMatch(/^NEXT_TELEMETRY_DISABLED=1 next /);
  expect(readFileSync("Dockerfile", "utf8").split(/^FROM /m).at(-1)).toMatch(/^ENV .*NEXT_TELEMETRY_DISABLED=1/m);
});
