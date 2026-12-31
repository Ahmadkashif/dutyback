import type { Metadata } from "next";
import type { ReactNode } from "react";
import { product } from "@config";
import { env } from "@/server/env";
import "./globals.css";

const description = "Dutyback reads your customs entry report, finds the tariff refunds a small importer is owed, shows the last day for each and prepares the refund file and broker letter.";
export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(env.appUrl), title: { default: `${product.name}: tariff refunds for small importers`, template: `%s | ${product.name}` }, description,
  openGraph: { type: "website", siteName: product.name, images: [{ url: "/share.png", width: 1200, height: 630, alt: "Dutyback, tariff refunds for small importers" }] }, twitter: { card: "summary_large_image" },
});
export const viewport = { themeColor: "#0f332b" };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><head><link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossOrigin="" /></head><body>{children}</body></html>;
}
