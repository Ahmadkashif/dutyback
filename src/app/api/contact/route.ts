import { z } from "zod";
import { addressOf, answer, json } from "@/server/api";
import { sendMail } from "@/server/email";
import { env } from "@/server/env";
import { limit } from "@/server/limit";

const Message = z.object({ name: z.string().trim().min(1).max(100), email: z.email("Check your email address"), message: z.string().trim().min(5, "Write a little more").max(4000) });
/** The contact page. Messages go to CONTACT_EMAIL, or wait in the outbox when no mail server is set. */
export const POST = (req: Request) => answer(req, async () => {
  limit(`contact:${addressOf(req.headers)}`, 5, 3600);
  const m = await json(req, Message, 20_000);
  await sendMail({ to: env.named("CONTACT_EMAIL") ?? "owner@example.com", subject: `Dutyback message from ${m.name.replace(/[\r\n]/g, " ")}`, text: `${m.name} <${m.email}>\n\n${m.message}` });
});
