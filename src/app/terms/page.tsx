// DRAFT. A lawyer must check this page before launch. See STATUS.md.
import type { Metadata } from "next";
import { Site } from "@/product/shell";
export const metadata: Metadata = { title: "Terms", description: "The terms for using Dutyback." };
export default function Page() {
  return (
    <Site text><h1>Terms</h1>
      <h2>What Dutyback is</h2><p>A tool that reads your customs entry data, compares it with published rules and prepares papers for you to check. It is not a customs broker, does not do customs business for you, and does not file anything. It is not a law firm and does not give legal advice.</p>
      <h2>What you decide</h2><p>You choose what to claim. Check entries, amounts and dates against your own records and with your customs broker or lawyer before you file. Rules change, and courts can change them quickly.</p>
      <h2>No promise of a refund</h2><p>Customs and the courts decide what is refunded. We can't promise an amount or a date.</p>
      <h2>Your data</h2><p>It stays yours. Load only data you have the right to use. You can download or delete it at any time.</p>
      <h2>Paying and stopping</h2><p>Plans are paid monthly in advance. You can stop at any time, and the plan ends with the month you paid for.</p>
      <h2>Fair use</h2><p>Don't try to break in, overload the service or use it to make false claims to customs.</p>
      <h2>Our responsibility</h2><p>This part needs our lawyer's wording before launch.</p></Site>
  );
}
