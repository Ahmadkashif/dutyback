import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { score } from "../../../eval/score.ts";
it("matches all 42 hand-worked entries, and the published comparison is still true", () => {
  const s = score();
  expect(s.rows.filter((r) => !r.full || !r.now).map((r) => ({ what: r.what, want: r.want, got: r.got }))).toEqual([]);
  expect([s.of, s.full, s.now, s.simple, s.careful, s.truth, s.simpleSays, s.carefulSays]).toEqual([42, 42, 42, 27, 34, 8105, 19194, 10174]);
});
it("shows the same numbers on the rules page and in the README", () => {
  const s = score(), wanted = [`${s.now} of ${s.of}`, `${s.simple} of ${s.of}`, `${s.careful} of ${s.of}`, `${s.of} made-up entries`, ...[s.truth, s.simpleSays, s.carefulSays].map((d) => `$${d.toLocaleString("en-US")}`)];
  for (const file of ["src/app/method/page.tsx", "README.md"]) { const text = readFileSync(file, "utf8"); for (const w of wanted) expect(text, file).toContain(w); }
});
