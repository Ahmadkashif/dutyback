// DRAFT. A lawyer must check this page before launch. See STATUS.md.
import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/product/shell";
export const metadata: Metadata = { title: "Privacy", description: "What Dutyback keeps, why, and how to download or delete it." };
export default function Page() {
  return (
    <Site text><h1>Privacy</h1>
      <h2>What we keep</h2><p>Your name, email and a scrambled form of your password. The reports and files you load, the entries in them, and the records you make. A log of who changed what in your workspace. Your network address and browser type, for each sign-in.</p>
      <h2>What we do with it</h2><p>We use it to run Dutyback for you, and for nothing else. We do not sell it, show ads or train models on it. Your entries are worked out by our own program on our own server and are not sent to an outside AI service.</p>
      <h2>Who else sees it</h2><p>People you invite to your workspace. If you pay, our payment company Stripe handles your card, and we never see the number. Our email provider sends the messages you ask for. Our hosting company stores the data.</p>
      <h2>How long</h2><p>Until you delete it. Sample workspaces go after 24 hours. Deleting a workspace deletes its entries, files and history at once. Copies in backups go when those backups expire.</p>
      <h2>Your choices</h2><p>Download everything from the Workspace page. Download or delete your account from the Account page. To ask anything else, <Link href="/contact">write to us</Link>.</p>
      <h2>Cookies</h2><p>We use one cookie to keep you signed in. There are no tracking cookies.</p></Site>
  );
}
