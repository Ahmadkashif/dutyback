import type { Metadata } from "next";
import { ContactForm } from "@/client/contact-form";
import { Site } from "@/product/shell";
export const metadata: Metadata = { title: "Contact", description: "Write to Dutyback with a question or a mistake you found." };
export default function Page() { return <Site><h1>Write to us</h1><p className="lead">Tell us what you were trying to do and what happened. If a rule or date looks wrong, say which one. We want to know that most.</p><ContactForm /></Site>; }
