import type { Rules } from "./rules.ts";

export type CapeFile = { name: string; text: string; entries: string[] };
/** The files customs' refund tool takes: one column, one title, no repeats, split at the limit. Refuses rather than writing a file customs would reject. */
export function capeFiles(numbers: string[], rules: Pick<Rules, "capeFile">, stem = "refund-declaration"): CapeFile[] {
  const { header, max, length } = rules.capeFile;
  const all = [...new Set(numbers)].sort();
  const wrong = all.filter((n) => n.length !== length || !/^[A-Z0-9]{3}\d+$/.test(n));
  if (wrong.length) throw new Error(`These entry numbers are not ${length} characters: ${wrong.slice(0, 5).join(", ")}`);
  const parts = Array.from({ length: Math.ceil(all.length / max) }, (_, i) => all.slice(i * max, (i + 1) * max));
  return parts.map((entries, i) => ({ name: `${stem}${parts.length > 1 ? `-${i + 1}-of-${parts.length}` : ""}.csv`, entries, text: [header, ...entries].join("\r\n") + "\r\n" }));
}
