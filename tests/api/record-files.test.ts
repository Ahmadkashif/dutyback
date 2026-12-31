import { expect, test } from "vitest";
import { db } from "@/server/db";
import { reportForm } from "./entry";
import { join, signUp } from "./helpers";

test("a member can't delete the file of a loaded report", async () => {
  const o = await signUp(), m = await join(o), { report } = await o.ok("POST", "/api/reports", reportForm());
  const { file_id } = db().prepare("select file_id from report where id = ?").get(report.id) as { file_id: string };
  expect((await m.call("DELETE", `/api/files/${file_id}`)).status).toBe(409);
  expect((await o.get(`/api/files/${file_id}`)).status).toBe(200);
});
