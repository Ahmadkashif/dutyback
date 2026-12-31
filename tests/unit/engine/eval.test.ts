import { expect, it } from "vitest";
import { score } from "../../../eval/score.ts";
it("matches all 40 hand-worked entries, and the published comparison is still true", () => {
  const s = score();
  expect(s.rows.filter((r) => !r.full || !r.now).map((r) => ({ what: r.what, want: r.want, got: r.got }))).toEqual([]);
  expect([s.of, s.full, s.now, s.simple, s.careful, s.truth, s.simpleSays, s.carefulSays]).toEqual([40, 40, 40, 25, 32, 8105, 19194, 10174]);
});
