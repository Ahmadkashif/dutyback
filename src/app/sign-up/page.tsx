import type { Metadata } from "next";
import Link from "next/link";
import { product } from "@config";
import { SignUpForm } from "@/client/account-forms";
import { Site } from "@/product/shell";
export const metadata: Metadata = { title: "Create account" };
export default function Page() {
  return <Site narrow><h1>Create your account</h1><p>{product.trialDays} days free, up to {product.trial.limits.entries} entries. No card.</p><SignUpForm /><p>By creating an account you agree to the <Link href="/terms">terms</Link> and <Link href="/privacy">privacy notice</Link>.</p><p>Have an account? <Link href="/sign-in">Sign in</Link></p></Site>;
}
