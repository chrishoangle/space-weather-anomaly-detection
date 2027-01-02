import { HOUR, type StormRecord } from "@/lib/evaluation";

/** One month as a strip: shaded storm window, one bar per run of flagged hours. */
export function Ribbon({
  rec, flags, tolerance, color, height = 44,
}: {
  rec: Pick<StormRecord, "t" | "peak">;
  flags: boolean[];
  tolerance: number;
  color: string;
  height?: number;
}) {
  const n = flags.length;
  const x = (t: number) => Math.min(n, Math.max(0, (t - rec.t[0]) / HOUR));
  const from = x(rec.peak - tolerance * HOUR);
  const to = x(rec.peak + tolerance * HOUR);
  let d = "";
  for (let i = 0; i < n; i++) {
    if (!flags[i]) continue;
    let end = i;
    while (flags[end + 1]) end++;
    d += `M${i} 0H${end + 1}V1H${i}Z`;
    i = end;
  }
  return (
    <svg viewBox={`0 0 ${n} 1`} preserveAspectRatio="none" aria-hidden className="block w-full rounded-sm bg-background/70" style={{ height }}>
      <rect x={from} width={to - from} height={1} fill="var(--storm)" opacity={0.3} />
      <path d={d} fill={color} />
    </svg>
  );
}
