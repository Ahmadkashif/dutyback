import type { MetadataRoute } from "next";
import { env } from "@/server/env";
export const dynamic = "force-dynamic";
export default (): MetadataRoute.Robots => ({ rules: { userAgent: "*", allow: "/", disallow: ["/app", "/api", "/invite", "/reset"] }, sitemap: `${env.appUrl}/sitemap.xml` });
