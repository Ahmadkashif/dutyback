import Link from "next/link";
import type { ReactNode } from "react";
import { Menu } from "@/client/menu";
import { Logo } from "./logo";

export const pages = [["/how-it-works", "How it works"], ["/pricing", "Pricing"], ["/method", "The rules we use"], ["/help", "Help"]] as const;
export function SiteHead({ quiet, over }: { quiet?: boolean; over?: boolean }) {
  return (
    <header className={`site-head${over ? " over" : ""}`}><div className="wrap">
      <Link className="mark" href="/"><Logo /></Link>
      {!quiet && <Menu>{pages.map(([to, name]) => <Link key={to} href={to}>{name}</Link>)}<Link href="/sign-in">Sign in</Link></Menu>}
    </div></header>
  );
}
export function SiteFoot() {
  return (
    <footer className="site-foot"><div className="wrap">
      <p>Dutyback sorts your customs entries and prepares papers. It is not a customs broker or a law firm, is not part of U.S. Customs and Border Protection, and files nothing for you.</p>
      <nav aria-label="Footer"><ul>{[...pages, ["/contact", "Contact"], ["/privacy", "Privacy"], ["/terms", "Terms"]].map(([to, name]) => <li key={to}><Link href={to}>{name}</Link></li>)}</ul></nav>
    </div></footer>
  );
}
/** A website page. `narrow` is for forms, `wide` lays itself out. */
export function Site({ children, narrow, text, wide }: { children: ReactNode; narrow?: boolean; text?: boolean; wide?: boolean }) {
  return <><a className="skip" href="#main">Skip to content</a><SiteHead quiet={narrow} /><main id="main" tabIndex={-1}>{wide ? children : <div className="wrap"><div className={`page${narrow ? " narrow" : ""}${text ? " text" : ""}`}>{children}</div></div>}</main><SiteFoot /></>;
}
