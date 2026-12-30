"use client";

import { memo, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { HOUR, type Feature, type StormRecord } from "@/lib/evaluation";
import { FEATURES, day, reading, shortStamp } from "@/lib/format";

type Row = { t: number; flagged: boolean } & Record<string, number | null | boolean>;

interface Props {
  rec: StormRecord;
  flags: boolean[];
  tolerance: number;
  color: string;
  /** Row range to draw, inclusive. Defaults to the whole window. */
  from?: number;
  to?: number;
  /** Row range of the episode being inspected. */
  focus?: [number, number];
  onSelect?: (row: number) => void;
}

function Readout({ active, payload }: { active?: boolean; payload?: readonly { payload?: Row }[] }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return <span>Hover or use the arrow keys on a chart to read values.</span>;
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      <strong className="text-foreground">{shortStamp(row.t)} UTC</strong>
      {Object.keys(FEATURES).map((key) => (
        <span key={key}>
          <strong className="font-medium text-foreground">{reading(row[key] as number | null, FEATURES[key as Feature].unit)}</strong>{" "}
          {FEATURES[key as Feature].label.replace("Solar wind ", "").replace("Proton ", "").toLowerCase().replace("kp", "Kp")}
        </span>
      ))}
      {row.flagged && <strong className="text-foreground">Flagged</strong>}
    </span>
  );
}

const TICK = { fill: "var(--muted-foreground)" };
const compact = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : String(Math.round(v * 10) / 10));

export const Telemetry = memo(function Telemetry({
  rec, flags, tolerance, color, from = 0, to = rec.t.length - 1, focus, onSelect,
}: Props) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const keys = useMemo(() => [...rec.features, "Kp"] as (Feature | "Kp")[], [rec]);

  const rows = useMemo<Row[]>(
    () =>
      rec.t.slice(from, to + 1).map((t, k) => {
        const i = from + k;
        const row: Row = { t, row: i, flagged: flags[i] };
        for (const key of keys) {
          const v = key === "Kp" ? rec.Kp[i] : rec.raw[key][i];
          row[key] = v;
          row[`${key}_flag`] = flags[i] ? v : null;
        }
        return row;
      }),
    [rec, flags, from, to, keys],
  );

  const t0 = rec.t[from];
  const t1 = rec.t[to];
  const clamp = (t: number) => Math.min(t1, Math.max(t0, t));
  const band: [number, number] = [clamp(rec.peak - tolerance * HOUR), clamp(rec.peak + tolerance * HOUR)];
  const step = t1 - t0 > 10 * 24 * HOUR ? 5 * 24 * HOUR : 24 * HOUR;
  const firstTick = Math.ceil(t0 / (24 * HOUR)) * 24 * HOUR;
  const ticks = Array.from({ length: Math.floor((t1 - firstTick) / step) + 1 }, (_, i) => firstTick + i * step);

  // The dots are far smaller than a fingertip, so a click selects the nearest
  // flagged hour within about 1% of the chart's width.
  const pick = (index: number) => {
    const reach = Math.max(1, Math.round(rows.length / 100));
    const near = rows
      .flatMap((r, i) => (r.flagged && Math.abs(i - index) <= reach ? [i] : []))
      .sort((a, b) => Math.abs(a - index) - Math.abs(b - index))[0];
    if (near !== undefined) onSelect?.(from + near);
  };

  return (
    <figure data-testid="telemetry">
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
        <li className="flex items-center gap-2"><i className="h-0.5 w-5 bg-signal" />Measured</li>
        <li className="flex items-center gap-2"><i className="size-2.5 rounded-full" style={{ background: color }} />Flagged hour</li>
        {band[1] > band[0] && <li className="flex items-center gap-2"><i className="h-4 w-5 rounded-sm bg-storm/25" />Storm window (±{tolerance} h)</li>}
        {focus && <li className="flex items-center gap-2"><i className="h-4 w-5 rounded-sm border border-foreground/60" />This anomaly</li>}
      </ul>
      <div ref={setSlot} className="my-3 h-30 overflow-hidden rounded-lg bg-background/60 px-3 py-2 font-mono text-xs leading-6 text-muted-foreground sm:h-16 lg:h-10" />

      {keys.map((key, index) => {
        const last = index === keys.length - 1;
        const { label, unit } = FEATURES[key];
        return (
          <div key={key} className="relative">
            <p className="text-sm">{label} <span className="text-muted-foreground">{unit && `(${unit})`}</span></p>
            <ChartContainer config={{}} className="aspect-auto w-full" style={{ height: last ? 128 : 102 }} aria-label={`${label} over time, with flagged hours marked`}>
              <LineChart
                data={rows} syncId="telemetry" margin={{ top: 6, right: 8, bottom: 6, left: 0 }}
                onClick={onSelect && ((state) => state.activeTooltipIndex != null && pick(Number(state.activeTooltipIndex)))}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="t" type="number" domain={[t0, t1]} ticks={ticks} tickFormatter={day}
                  tick={TICK} hide={!last} tickLine={false} axisLine={false} height={26}
                />
                <YAxis tick={TICK} interval={0} width={44} tickCount={3} tickLine={false} axisLine={false} tickFormatter={compact} domain={key === "Kp" ? [0, 9] : ["auto", "auto"]} />
                {band[1] > band[0] && <ReferenceArea x1={band[0]} x2={band[1]} fill="var(--storm)" fillOpacity={0.16} />}
                {focus && (
                  <ReferenceArea
                    x1={clamp(rec.t[focus[0]] - HOUR / 2)} x2={clamp(rec.t[focus[1]] + HOUR / 2)}
                    fill="transparent" stroke="var(--foreground)" strokeOpacity={0.6}
                  />
                )}
                <Tooltip
                  cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.5 }}
                  portal={index === 0 ? slot : undefined}
                  content={index === 0 ? <Readout /> : () => null}
                  wrapperStyle={index === 0 ? { position: "static", transform: "none", visibility: "visible" } : undefined}
                  isAnimationActive={false}
                />
                <Line dataKey={key} type={key === "Kp" ? "step" : "linear"} stroke="var(--signal)" strokeWidth={1.5} dot={false} activeDot={false} isAnimationActive={false} />
                <Line
                  dataKey={`${key}_flag`} stroke="none" isAnimationActive={false} activeDot={false}
                  dot={({ cx, cy, payload }) =>
                    cy == null || payload[`${key}_flag`] == null ? <g key={payload.t} /> : (
                      <circle
                        key={payload.t} cx={cx} cy={cy} r={3} fill={color} stroke="none"
                        className={onSelect && "cursor-pointer"}
                      />
                    )
                  }
                />
              </LineChart>
            </ChartContainer>
          </div>
        );
      })}
    </figure>
  );
});
