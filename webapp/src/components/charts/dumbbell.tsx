import { fixed } from "@/lib/format";
import type { matchedBudget } from "@/lib/build-data";

const MAX = 0.6;
const at = (v: number) => `${(v / MAX) * 100}%`;

/** Baseline precision per storm, before and after matching the forest's alert budget. */
export function Dumbbell({ rows }: { rows: ReturnType<typeof matchedBudget> }) {
  return (
    <figure>
      <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
        <li className="flex items-center gap-2"><i className="size-3 rounded-full border-2 border-spc" />Baseline at 3σ</li>
        <li className="flex items-center gap-2"><i className="size-3 rounded-full bg-spc" />Baseline, matched budget</li>
        <li className="flex items-center gap-2"><i className="h-4 w-1 rounded-full bg-forest" />Isolation Forest</li>
      </ul>
      <div className="space-y-4">
        {rows.map((r) => (
          <div key={r.name} className="grid gap-x-4 gap-y-1 sm:grid-cols-[9.5rem_1fr]">
            <span className="text-sm">{r.name}</span>
            <div
              role="img"
              aria-label={`${r.name}: baseline precision ${fixed(r.baseline)} at 3 sigma, ${fixed(r.matched)} at matched budget, Isolation Forest ${fixed(r.forest)}`}
              className="relative h-6"
            >
              <span className="absolute top-1/2 h-px w-full bg-border" />
              <span
                className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-spc/60"
                style={{ left: at(Math.min(r.baseline, r.matched)), width: at(Math.abs(r.baseline - r.matched)) }}
              />
              <span className="absolute top-0.5 h-5 w-1 -translate-x-1/2 rounded-full bg-forest" style={{ left: at(r.forest) }} />
              <span className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-spc bg-card" style={{ left: at(r.baseline) }} />
              <span className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full bg-spc ring-2 ring-card" style={{ left: at(r.matched) }} />
            </div>
          </div>
        ))}
        <div className="grid gap-x-4 sm:grid-cols-[9.5rem_1fr]" aria-hidden>
          <span className="hidden sm:block" />
          <div className="relative h-5 font-mono text-xs text-muted-foreground">
            {[0, 0.2, 0.4, 0.6].map((v) => (
              <span key={v} className={v === 0 ? "absolute" : v === MAX ? "absolute right-0" : "absolute -translate-x-1/2"} style={v === MAX ? undefined : { left: at(v) }}>
                {v.toFixed(1)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-2 text-sm text-muted-foreground">Precision: the share of flagged hours within 24 hours of the storm peak.</figcaption>
    </figure>
  );
}
