"use client";

import { memo, useMemo, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { ChartContainer } from "@/components/ui/chart";
import { DETECTORS, HOUR, type Episode, type Feature, type StormRecord, type DetectorKey, scoreOf } from "@/lib/evaluation";
import { FEATURES, day, fixed, reading, shortStamp } from "@/lib/format";

const DAY = 24 * HOUR;
/** Width of the value axis and the right margin, in pixels. */
const AXIS = 48;
const MARGIN = 10;
const TICK = { fill: "var(--muted-foreground)" };
const SHORT: Record<Feature | "Kp", string> = {
  speed: "speed", density: "density", temperature: "temperature", imf_magnitude: "field", Kp: "Kp",
};
const compact = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : String(Math.round(v * 100) / 100));

type Row = { t: number; row: number; flagged: boolean; score: number | null; hit: number | null } & Record<string, number | boolean | null>;

function Readout({ active, payload }: { active?: boolean; payload?: readonly { payload?: Row }[] }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return <span><><span className="pointer-coarse:hidden">Point at the chart to read values. Drag across it to zoom.</span><span className="hidden pointer-coarse:inline">Tap the chart to read values.</span></></span>;
  return (
    <span className="flex flex-wrap gap-x-4">
      <strong className="text-foreground">{shortStamp(row.t)} UTC</strong>
      <span>
        <strong className="font-medium text-foreground">{row.score === null ? "not scored" : fixed(row.score, 2)}</strong> score{row.flagged && ", flagged"}
      </span>
      {(Object.keys(FEATURES) as (Feature | "Kp")[]).map((key) => (
        <span key={key}>
          <strong className="font-medium text-foreground">{reading(row[key] as number | null, FEATURES[key].unit)}</strong> {SHORT[key]}
        </span>
      ))}
    </span>
  );
}

interface Props {
  rec: StormRecord;
  detector: DetectorKey;
  flags: boolean[];
  episodes: Episode[];
  cutoff: number;
  tolerance: number;
  onSelect: (episode: Episode) => void;
}

/**
 * The detector's score against its cutoff, above the readings it came from.
 * All panels share one time axis, so zooming or pointing at one moves them all.
 */
export const StormChart = memo(function StormChart({ rec, detector, flags, episodes, cutoff, tolerance, onSelect }: Props) {
  const last = rec.t.length - 1;
  const [range, setRange] = useState<[number, number]>([0, last]);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const anchor = useRef<number | null>(null);
  const dragged = useRef(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [from, to] = range;
  const color = `var(--${DETECTORS[detector].family})`;
  const spc = DETECTORS[detector].family === "spc";

  const keys = useMemo(() => [...rec.features, "Kp"] as (Feature | "Kp")[], [rec]);
  const rows = useMemo<Row[]>(() => {
    const score = scoreOf(rec, detector);
    const z = detector === "spc_cal" || detector === "spc_kp" ? rec[detector] : null;
    return rec.t.slice(from, to + 1).map((t, k) => {
      const i = from + k;
      const row: Row = { t, row: i, flagged: flags[i], score: score[i], hit: flags[i] ? score[i] : null };
      for (const key of keys) {
        const value = key === "Kp" ? rec.Kp[i] : rec.raw[key][i];
        row[key] = value;
        // Mark only the readings that crossed the cutoff themselves.
        const own = z && key !== "Kp" ? z[key][i] : null;
        row[`${key}_hit`] = flags[i] && own !== null && Math.abs(own) >= cutoff ? value : null;
      }
      return row;
    });
  }, [rec, detector, flags, keys, cutoff, from, to]);

  const t0 = rec.t[from];
  const t1 = rec.t[to];
  const clamp = (t: number) => Math.min(t1, Math.max(t0, t));
  const storm = [clamp(rec.peak - tolerance * HOUR), clamp(rec.peak + tolerance * HOUR)];
  const days = (t1 - t0) / DAY;
  const step = days > 16 ? 5 * DAY : days > 8 ? 2 * DAY : days > 2 ? DAY : 6 * HOUR;
  const unit = Math.min(step, DAY);
  const first = Math.ceil(t0 / unit) * unit;
  const ticks = Array.from({ length: Math.max(0, Math.floor((t1 - first) / step) + 1) }, (_, i) => first + i * step);

  const peakRow = Math.round((rec.peak - rec.t[0]) / HOUR);
  const near: [number, number] = [Math.max(0, peakRow - 96), Math.min(last, peakRow + 96)];
  const whole = from === 0 && to === last;
  const isNear = from === near[0] && to === near[1];
  const shown = episodes.filter((e) => e.end >= from && e.start <= to);

  // Pointer handling reads the DOM directly. Recharts delivers its mouse events
  // a frame late, by which time a press, drag and release can be out of step.
  const rowAt = (event: React.PointerEvent | React.MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left - AXIS) / (box.width - AXIS - MARGIN);
    return from + Math.round(Math.min(1, Math.max(0, x)) * (to - from));
  };
  const pointer = {
    onPointerDown: (event: React.PointerEvent) => {
      dragged.current = false;
      // Touch drags belong to page scrolling.
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      anchor.current = rowAt(event);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (anchor.current === null) return;
      const row = rowAt(event);
      // Anything shorter is a slightly wobbly click.
      if (Math.abs(row - anchor.current) >= 6) dragged.current = true;
      if (dragged.current) setDrag([Math.min(anchor.current, row), Math.max(anchor.current, row)]);
    },
    onPointerUp: (event: React.PointerEvent) => {
      if (anchor.current !== null && dragged.current) {
        const row = rowAt(event);
        const next: [number, number] = [Math.min(anchor.current, row), Math.max(anchor.current, row)];
        if (next[1] - next[0] >= 6) setRange(next);
      }
      anchor.current = null;
      setDrag(null);
    },
    onPointerLeave: () => {
      anchor.current = null;
      setDrag(null);
    },
    onClick: (event: React.MouseEvent) => {
      if (dragged.current) return;
      const row = rowAt(event);
      const reach = Math.max(1, Math.round(rows.length / 100));
      const gap = (e: Episode) => Math.max(e.start - row, row - e.end, 0);
      const hit = shown.filter((e) => gap(e) <= reach).sort((a, b) => gap(a) - gap(b))[0];
      if (hit) onSelect(hit);
    },
  };

  const shared = (
    <>
      <CartesianGrid vertical={false} stroke="var(--border)" />
      {storm[1] > storm[0] && <ReferenceArea x1={storm[0]} x2={storm[1]} fill="var(--storm)" fillOpacity={0.16} />}
      {shown.map((e) => (
        <ReferenceArea
          key={e.start} x1={clamp(rec.t[e.start] - HOUR / 2)} x2={clamp(rec.t[e.end] + HOUR / 2)}
          fill={color} fillOpacity={0.2} ifOverflow="hidden"
        />
      ))}
      {drag && (
        <ReferenceArea x1={rec.t[drag[0]]} x2={rec.t[drag[1]]} fill="var(--foreground)" fillOpacity={0.15} />
      )}
    </>
  );
  const axis = { dataKey: "t", type: "number" as const, domain: [t0, t1], ticks, tick: TICK, tickLine: false, axisLine: false };
  const margin = { top: 6, right: MARGIN, bottom: 4, left: 0 };
  const cursor = { stroke: "var(--foreground)", strokeOpacity: 0.5 };
  const chartClass = "aspect-auto w-full cursor-crosshair select-none";

  return (
    <figure data-testid="storm-chart">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <li className="flex items-center gap-2"><i className="h-4 w-3 rounded-sm" style={{ background: color, opacity: 0.6 }} />Flagged</li>
          <li className="flex items-center gap-2"><i className="h-4 w-5 rounded-sm bg-storm/25" />Storm window (±{tolerance} h)</li>
          <li className="flex items-center gap-2"><i className="h-0.5 w-5 bg-foreground" />Cutoff, {spc ? `${fixed(cutoff, 1)}σ` : fixed(cutoff, 2)}</li>
          {spc && <li className="flex items-center gap-2"><i className="size-2.5 rounded-full" style={{ background: color }} />Reading that crossed it</li>}
        </ul>
        <div role="group" aria-label="Time range" className="flex gap-2">
          <Button variant={whole ? "secondary" : "outline"} aria-pressed={whole} onClick={() => setRange([0, last])}>Whole month</Button>
          <Button variant={isNear ? "secondary" : "outline"} aria-pressed={isNear} onClick={() => setRange(near)}>Around the storm</Button>
        </div>
      </div>
      <div ref={setSlot} className="my-3 h-30 overflow-hidden rounded-lg bg-background/60 px-3 py-2 font-mono text-xs leading-6 text-muted-foreground sm:h-16 lg:h-10" />

      <div {...pointer} data-testid="plots">
      <p className="text-sm font-medium">
        Detector score <span className="font-normal text-muted-foreground">{spc ? "(largest distance from quiet, in σ)" : "(0 to 1, higher is more unusual)"}</span>
      </p>
      <ChartContainer config={{}} className={chartClass} style={{ height: 176 }} aria-label={`Detector score over time. Hours at or above ${fixed(cutoff, 2)} are flagged.`}>
        <LineChart data={rows} syncId="storm" margin={margin}>
          {shared}
          <XAxis {...axis} hide />
          <YAxis tick={TICK} width={AXIS} tickCount={4} tickLine={false} axisLine={false} tickFormatter={compact} domain={spc ? [0, "auto"] : [0.3, 0.9]} />
          <Tooltip
            cursor={cursor} portal={slot} content={<Readout />} isAnimationActive={false}
            wrapperStyle={{ position: "static", transform: "none", visibility: "visible" }}
          />
          <Line dataKey="score" stroke="var(--signal)" strokeWidth={1.5} dot={false} activeDot={false} isAnimationActive={false} />
          <Line dataKey="hit" stroke={color} strokeWidth={2.5} dot={{ r: 1.5, fill: color, strokeWidth: 0 }} activeDot={false} isAnimationActive={false} />
          <ReferenceLine
            y={cutoff} stroke="var(--foreground)" strokeWidth={1.5} ifOverflow="extendDomain"
          />
        </LineChart>
      </ChartContainer>

      {keys.map((key, index) => {
        const bottom = index === keys.length - 1;
        const { label, unit } = FEATURES[key];
        return (
          <div key={key} className="mt-1">
            <p className="text-sm">{label} {unit && <span className="text-muted-foreground">({unit})</span>}</p>
            <ChartContainer config={{}} className={chartClass} style={{ height: bottom ? 110 : 84 }} aria-label={`${label} over time`}>
              <LineChart data={rows} syncId="storm" margin={margin}>
                {shared}
                <XAxis {...axis} tickFormatter={days > 2 ? day : shortStamp} hide={!bottom} height={26} />
                <YAxis tick={TICK} interval={0} width={AXIS} tickCount={3} tickLine={false} axisLine={false} tickFormatter={compact} domain={key === "Kp" ? [0, 9] : ["auto", "auto"]} />
                <Tooltip cursor={cursor} content={() => null} isAnimationActive={false} />
                <Line dataKey={key} type={key === "Kp" ? "step" : "linear"} stroke="var(--signal)" strokeWidth={1.5} dot={false} activeDot={false} isAnimationActive={false} />
                {spc && key !== "Kp" && (
                  <Line dataKey={`${key}_hit`} stroke="none" dot={{ r: 2.5, fill: color, strokeWidth: 0 }} activeDot={false} isAnimationActive={false} />
                )}
              </LineChart>
            </ChartContainer>
          </div>
        );
      })}
      </div>
    </figure>
  );
});
