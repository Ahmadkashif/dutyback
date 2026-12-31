import { undo } from "@/product/reports";
import { api } from "@/server/api";

/** Undoes a report load. The report stays in the list, marked as undone. */
export const DELETE = api(({ ws, params }) => {
  const report = undo(ws.data, params.id);
  ws.record("report.undone", report.name);
});
