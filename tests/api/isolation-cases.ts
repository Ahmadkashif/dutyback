import { claimId, firstKey, newEntry, reportForm } from "./entry";
import { pdf, type Person, upload } from "./helpers";

/**
 * One line for each address with an id in it. `make` creates the thing as its owner and returns its address.
 * The isolation test tries every method on it from another workspace. A route that is missing here fails the test.
 */
export const cases: Record<string, { make: (p: Person) => Promise<string>; change?: unknown }> = {
  "/api/files/[id]": { make: async (p) => `/api/files/${(await p.ok("POST", "/api/files", upload("secret.pdf", pdf))).file.id}` },
  "/api/entries/[id]": { make: async (p) => `/api/entries/${(await p.ok("POST", "/api/entries", newEntry({ note: "SECRET-A" }))).entry.id}`, change: { note: "stolen" } },
  "/api/reports/[id]": { make: async (p) => `/api/reports/${(await p.ok("POST", "/api/reports", reportForm())).report.id}` },
  "/api/claims/[id]": { make: async (p) => { const key = await firstKey(p); await p.ok("POST", "/api/claims", { keys: [key], state: "filed", on: "2026-06-01", reference: "SECRET-A" }); return `/api/claims/${claimId(p.ws)}`; } },
  "/api/packs/[id]": { make: async (p) => `/api/packs/${(await p.ok("POST", "/api/packs", { keys: [await firstKey(p)], title: "SECRET-A", approvedBy: "Pat Lee", checked: true })).pack.id}` },
};

/** Routes that do not need a workspace. Everything else must answer 401 to a stranger. */
export const open = ["/api/auth/[...all]", "/api/contact", "/api/health", "/api/sample", "/api/billing/webhook"];
