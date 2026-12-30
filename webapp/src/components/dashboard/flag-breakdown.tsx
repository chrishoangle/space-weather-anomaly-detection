import { type Metrics, type Outcome } from "@/lib/evaluation";
import { percent } from "@/lib/format";

const KINDS: { key: Outcome; label: string; color: string }[] = [
  { key: "storm", label: "In the storm window", color: "var(--good)" },
  { key: "uncatalogued", label: "Outside it, but Kp was 5 or more", color: "var(--warn)" },
  { key: "unsettled", label: "Outside it, Kp 3 to 5", color: "var(--signal)" },
  { key: "quiet", label: "Outside it, Kp below 3", color: "var(--destructive)" },
];

/** Splits the flagged hours by what was happening, which precision alone hides. */
export function FlagBreakdown({ counts, metrics }: { counts: Record<Outcome, number>; metrics: Metrics }) {
  if (!metrics.flagged) return null;
  return (
    <section className="rounded-2xl border bg-card p-4 sm:p-5" data-testid="breakdown">
      <h2 className="font-medium">
        {counts.uncatalogued > 0
          ? `${counts.uncatalogued} of the ${metrics.fp} false alarms came during storm-level activity`
          : "What the flagged hours were"}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The catalogue lists one storm per month, so flagging any other storm counts as a mistake.
      </p>
      <div aria-hidden className="mt-4 flex h-4 gap-0.5 overflow-hidden rounded-sm">
        {KINDS.filter((k) => counts[k.key]).map((k) => (
          <div key={k.key} className="min-w-1 transition-[flex-grow] duration-300" style={{ background: k.color, flexGrow: counts[k.key], flexBasis: 0 }} />
        ))}
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {KINDS.map((k) => (
          <div key={k.key} className="relative pl-5">
            <dt className="text-muted-foreground before:absolute before:top-1 before:left-0 before:size-3 before:rounded-sm before:bg-(--kind)" style={{ "--kind": k.color } as React.CSSProperties}>{k.label}</dt>
            <dd><strong className="font-semibold">{counts[k.key]} h</strong> <span className="text-muted-foreground">({percent(counts[k.key] / metrics.flagged, 0)})</span></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
