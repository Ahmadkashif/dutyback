/** Containers piled from the ground up, `across` in the widest row. Each stands for the same sum. */
export function Pile({ boxes, across, label }: { boxes: number; across: number; label: string }) {
  const w = 40, h = 17, rows: number[] = [];
  for (let left = boxes, wide = across; left > 0; wide = Math.max(1, wide - (rows.length % 2 ? 0 : 1))) { const n = Math.min(left, wide); rows.push(n); left -= n; }
  const W = across * (w + 2) + (rows.length > 1 ? 10 : 0), H = rows.length * (h + 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W * 1.15} role="img" aria-label={label}>{rows.flatMap((n, r) => Array.from({ length: n }, (_, i) => {
      const x = i * (w + 2) + ((r * 13) % 11), y = H - (r + 1) * (h + 1);
      return <path key={`${r}-${i}`} d={`M${x} ${y}h${w}v${h}h${-w}zM${x + 8} ${y + 4}v9M${x + 14} ${y + 4}v9M${x + 20} ${y + 4}v9M${x + 26} ${y + 4}v9M${x + 32} ${y + 4}v9`} fill="currentColor" stroke="var(--pile-line)" strokeWidth="1.2" />;
    }))}</svg>
  );
}
