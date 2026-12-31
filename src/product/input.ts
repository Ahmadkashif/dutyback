import { z } from "zod";
import { isDay } from "@/engine/dates";
import { fields, readEntryNumber, readHts } from "@/engine/import";
import type { Mapping } from "@/engine/import";

export const day = z.string().refine(isDay, "Give a real date");
const maybeDay = z.union([day, z.literal("").transform(() => null), z.null()]);
const cents = z.number().int("Use dollars and cents").min(0, "Can't be below zero").max(1e12);
const words = (max: number) => z.string().trim().max(max, "That is too long").transform((s) => s || null).nullable();
export const entryNumber = z.string().transform((s, ctx) => {
  const n = readEntryNumber(s);
  if ("problem" in n) { ctx.addIssue({ code: "custom", message: n.problem }); return z.NEVER; }
  return n.number;
});
const tariffRow = z.object({
  line: z.number().int().min(1).max(9999),
  hts: z.string().transform((s, ctx) => { const h = readHts(s); if (!h) { ctx.addIssue({ code: "custom", message: "Check this tariff number" }); return z.NEVER; } return h; }),
  duty: cents, value: cents.nullable(), rate: z.number().min(0).max(1000).nullable(),
  origin: z.string().trim().toUpperCase().regex(/^([A-Z]{2})?$/, "Use two letters, such as CN").transform((s) => s || null).nullable(),
  claim: z.string().trim().max(20).nullable(), description: words(200),
});
const entryFields = {
  importer: words(40), type: z.string().trim().regex(/^(\d{2})?$/, "Use two digits, such as 01").transform((s) => s || null).nullable(),
  entryDate: maybeDay, paidDate: maybeDay, liquidation: z.enum(["open", "liquidated", "extended", "suspended", "unknown"]), liquidationDate: maybeDay,
  rows: z.array(tariffRow).min(1, "Add at least one tariff line").max(2000), openProtest: z.boolean(), onDrawback: z.boolean(), note: z.string().trim().max(2000),
};
export const NewEntry = z.object({ number: entryNumber, ...entryFields });
export const EntryChange = z.object(entryFields).partial();
export const NewClaims = z.object({
  keys: z.array(z.string().max(60)).min(1, "Pick at least one entry").max(10_000), state: z.enum(["filed", "accepted", "rejected", "paid", "dismissed"]), on: day,
  reference: words(100).optional(), reason: words(300).optional(), paid: cents.nullable().optional(),
});
export const NewPack = z.object({ keys: z.array(z.string().max(60)).min(1, "Pick at least one entry").max(10_000), title: z.string().trim().min(1, "Give the pack a name").max(120), approvedBy: z.string().trim().min(2, "Type the name of the person who checked the list").max(100), checked: z.literal(true, "Tick the box to say you checked the list") });
export const ProfileChange = z.object({
  importers: z.array(z.string().trim().min(3).max(40)).max(50), corporation: z.boolean(), bankReady: z.enum(["yes", "no", "unknown"]), ownLawsuit: z.boolean(),
  exported: z.record(z.string().regex(/^\d{4,10}$/, "Use the tariff number"), z.number().min(0).max(100)),
});
export const mappingOf = (s: string): Mapping | undefined => (s ? z.partialRecord(z.enum(Object.keys(fields) as [keyof typeof fields]), z.number().int().min(0).max(500)).parse(JSON.parse(s)) : undefined);
