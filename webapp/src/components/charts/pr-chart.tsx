"use client";

import { memo, useMemo } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import {
  DETECTORS, DETECTOR_KEYS, type CurvePoint, type DetectorKey, type Metrics, type StormRecord, prCurve,
} from "@/lib/evaluation";
import { fixed } from "@/lib/format";

/** Every threshold for every detector, with the current setting marked. */
export const PrChart = memo(function PrChart({
  rec, detector, truth, now,
}: {
  rec: StormRecord;
  detector: DetectorKey;
  truth: boolean[];
  now: Metrics;
}) {
  const curves = useMemo(() => DETECTOR_KEYS.map((key) => ({ key, points: prCurve(rec, key, truth) })), [rec, truth]);
  const color = `var(--${DETECTORS[detector].family})`;
  const others = curves.filter((c) => c.key !== detector);
  const mine = curves.find((c) => c.key === detector)!;
  return (
    <figure>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
        <li className="flex items-center gap-2"><i className="h-0.5 w-5" style={{ background: color }} />{DETECTORS[detector].label}</li>
        <li className="flex items-center gap-2"><i className="h-0.5 w-5 bg-signal/50" />Other three</li>
        <li className="flex items-center gap-2"><i className="size-3 rounded-full bg-foreground" />Current setting</li>
      </ul>
      <ChartContainer config={{}} className="aspect-auto h-80 w-full" aria-label={`Precision against recall. Current setting: precision ${fixed(now.precision)}, recall ${fixed(now.recall)}.`}>
        <LineChart margin={{ top: 8, right: 12, bottom: 18, left: 4 }}>
          <CartesianGrid stroke="var(--border)" />
          <XAxis tick={{ fill: "var(--muted-foreground)" }} dataKey="recall" type="number" domain={[0, 1]} tickCount={5} tickLine={false} axisLine={false} label={{ value: "Recall", position: "insideBottom", offset: -12, fill: "var(--muted-foreground)" }} />
          <YAxis tick={{ fill: "var(--muted-foreground)" }} dataKey="precision" type="number" domain={[0, 1]} tickCount={5} width={48} tickLine={false} axisLine={false} label={{ value: "Precision", angle: -90, position: "insideLeft", fill: "var(--muted-foreground)" }} />
          {others.map((c) => (
            <Line key={c.key} data={c.points} dataKey="precision" stroke="var(--signal)" strokeOpacity={0.45} strokeWidth={1.25} dot={false} activeDot={false} isAnimationActive={false} tooltipType="none" />
          ))}
          <Line data={mine.points} dataKey="precision" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
          <Tooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = payload?.at(-1)?.payload as CurvePoint | undefined;
              if (!active || !point) return null;
              return (
                <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-xl">
                  <p className="font-medium">Top {point.budget} hours flagged</p>
                  <p className="text-muted-foreground">Precision {fixed(point.precision)}, recall {fixed(point.recall)}</p>
                </div>
              );
            }}
          />
          {Number.isFinite(now.precision) && Number.isFinite(now.recall) && (
            <ReferenceDot x={now.recall} y={now.precision} r={6} fill="var(--foreground)" stroke="var(--card)" strokeWidth={2} />
          )}
        </LineChart>
      </ChartContainer>
    </figure>
  );
});
