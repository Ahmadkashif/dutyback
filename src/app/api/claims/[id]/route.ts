import { showEntry } from "@/engine/format";
import type { ClaimRow } from "@/product/book";
import { api } from "@/server/api";

export const DELETE = api(({ ws, params }) => {
  const c = ws.data.remove<ClaimRow>("claim", params.id, "That record");
  ws.record("claim.removed", showEntry(c.entry), c);
});
