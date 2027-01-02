"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Profile } from "@/engine/types";
import { Form } from "./form";
import { send } from "./send";

/** Asked when the entries name more than one importer. Nothing counts as the user's own before the answer. */
export function WhoseNumber({ profile, numbers }: { profile: Profile; numbers: { number: string; entries: string }[] }) {
  const router = useRouter(), { corporation, bankReady, ownLawsuit, exported } = profile, shown = numbers.slice(0, 20);
  return (
    <section className="note warn" aria-labelledby="whose">
      <h2 id="whose">Which importer number is yours?</h2>
      <p>Your entries name {numbers.length} importers. One may be a courier or a supplier, and only the importer or its broker can claim. Until you tell us, no entry with a number counts as yours to file.</p>
      <Form button="These are mine" done={() => router.refresh()} action={async (_, form) => {
        const importers = [...new FormData(form)].filter(([k]) => k === "mine").map(([, v]) => String(v));
        if (!importers.length) throw new Error("Tick at least one number.");
        await send("/api/profile", { importers, corporation, bankReady, ownLawsuit, exported }, "PUT");
      }}>
        {shown.map((n) => <label className="check num" key={n.number}><input type="checkbox" name="mine" value={n.number} /> <span>{n.number}, on {n.entries}</span></label>)}
      </Form>
      <p>{numbers.length > shown.length && `And ${numbers.length - shown.length} more. `}If yours is not here, type it under <Link href="/app/details">Your details</Link>. That page also asks about your bank details, business type and any lawsuit.</p>
    </section>
  );
}
