import type { Metadata } from "next";
import { EntryForm } from "@/client/entry-form";
export const metadata: Metadata = { title: "Type in an entry" };
export default function Page() { return <><h1>Type in an entry</h1><p className="lead">Copy these from the entry summary, customs form 7501. Your broker has it.</p><EntryForm /></>; }
