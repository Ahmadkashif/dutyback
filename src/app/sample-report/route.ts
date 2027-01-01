import { publicDay } from "@/product/book";
import { sampleCsv } from "@/product/seed";

/** A made-up report to try the product with. */
export const dynamic = "force-dynamic";
export const GET = () => new Response(sampleCsv(publicDay()), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="sample-es003-report.csv"' } });
