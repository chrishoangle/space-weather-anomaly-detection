"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Ribbon } from "@/components/charts/ribbon";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { DETECTORS, type DetectorKey, type Feature, type StormRecord, scoreOf } from "@/lib/evaluation";
import { FEATURES, day, shortStamp } from "@/lib/format";
import { cn } from "@/lib/utils";

const ORDER: (Feature | "Kp")[] = ["imf_magnitude", "speed", "density", "temperature", "Kp"];
const number = (v: number, digits = 1) => v.toLocaleString("en-US", { maximumFractionDigits: digits });

/** Hours of data per second of replay: fast through the month, slow through the storm. */
const PACE = { month: 50, storm: 16 };
/** With reduced motion the replay moves a day at a time instead of sliding. */
const STEP = { hours: 24, ms: 800 };

/** Advances `hour` while playing, and stops itself on the last hour. */
function usePlayback(hour: number, last: number, truth: boolean[], onHour: (hour: number) => void) {
  const [playing, setPlaying] = useState(false);
  const now = useRef(hour);
  useEffect(() => { now.current = hour; }, [hour]);

  useEffect(() => {
    if (!playing) return;
    const go = (to: number) => {
      const next = Math.min(last, to);
      if (next !== now.current) onHour(next);
      now.current = next;
      if (next === last) setPlaying(false);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const timer = setInterval(() => go(now.current + STEP.hours), STEP.ms);
      return () => clearInterval(timer);
    }
    let frame = 0;
    let before = performance.now();
    let exact = now.current;
    const tick = (time: number) => {
      // After a stall, carry on from the same hour instead of leaping ahead.
      const seconds = Math.min(0.1, Math.max(0, time - before) / 1000);
      before = time;
      exact += seconds * (truth[Math.min(last, Math.floor(exact))] ? PACE.storm : PACE.month);
      go(Math.floor(exact));
      if (exact < last) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, last, truth, onHour]);

  return [playing, setPlaying] as const;
}

/**
 * One reading over the whole month, drawn twice: faint for what is still to
 * come, bright up to the replay hour. Only the clip moves, so a frame of
 * playback does not redraw any line.
 */
const Trace = memo(function Trace({ values, from, to, step, cutoff }: {
  values: (number | null)[]; from: number; to: number; step?: boolean; cutoff?: number;
}) {
  const y = (v: number) => 100 - ((v - from) / (to - from || 1)) * 100;
  let d = "";
  values.forEach((v, i) => {
    if (v === null) return;
    const fresh = i === 0 || values[i - 1] === null;
    d += fresh ? `M${i} ${y(v)}H${i + 1}` : step ? `V${y(v)}H${i + 1}` : `L${i + 0.5} ${y(v)}`;
  });
  const line = (className: string) => (
    <svg viewBox={`0 0 ${values.length} 100`} preserveAspectRatio="none" aria-hidden className={cn("absolute inset-0 size-full overflow-visible", className)}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
  return (
    <>
      {line("text-input")}
      {cutoff !== undefined && cutoff >= from && cutoff <= to && (
        <span className="absolute inset-x-0 border-t border-dashed border-muted-foreground" style={{ top: `${y(cutoff)}%` }} />
      )}
      {line("text-spc [clip-path:inset(-4px_calc(100%-var(--now))_-4px_0)]")}
    </>
  );
});

interface Props {
  rec: StormRecord;
  detector: DetectorKey;
  flags: boolean[];
  truth: boolean[];
  tolerance: number;
  cutoff: number;
  hour: number;
  onHour: (hour: number) => void;
  onPlaying: (playing: boolean) => void;
}

export function Replay({ rec, detector, flags, truth, tolerance, cutoff, hour, onHour, onPlaying }: Props) {
  const last = rec.t.length - 1;
  const [playing, setPlaying] = usePlayback(hour, last, truth, onHour);
  useEffect(() => onPlaying(playing), [playing, onPlaying]);
  const color = `var(--${DETECTORS[detector].family})`;
  const spc = DETECTORS[detector].family === "spc";

  const jump = (to: number) => {
    setPlaying(false);
    onHour(Math.min(last, Math.max(0, to)));
  };
  const play = () => {
    if (!playing && hour === last) onHour(0);
    setPlaying(!playing);
  };

  const score = useMemo(() => scoreOf(rec, detector), [rec, detector]);
  const rows = useMemo(() => [
    {
      key: "score", label: "Detector score", unit: spc ? "σ" : "", digits: 2, values: score,
      from: spc ? 0 : 0.3, to: spc ? Math.max(cutoff, ...score.map((v) => v ?? 0)) : 0.9,
    },
    ...ORDER.map((key) => {
      const values = key === "Kp" ? rec.Kp : rec.raw[key];
      const known = values.filter((v) => v !== null);
      return {
        key, ...FEATURES[key], digits: key === "temperature" || key === "speed" ? 0 : 1, values,
        from: key === "Kp" ? 0 : Math.min(...known), to: key === "Kp" ? 9 : Math.max(...known),
      };
    }),
  ], [rec, score, spc, cutoff]);

  let all = 0;
  let inStorm = 0;
  for (let i = 0; i <= hour; i++) {
    if (!flags[i]) continue;
    all++;
    if (truth[i]) inStorm++;
  }
  const state = flags[hour] ? "Alert raised" : score[hour] === null ? "Not scored, a reading is missing" : "No alert";

  // Dragging on the charts scrubs. Touch is left alone, because it scrolls the page.
  const scrub = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse" || event.buttons !== 1) return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    jump(Math.floor(((event.clientX - box.left) / box.width) * rec.t.length));
  };
  const overlay = <span aria-hidden className="absolute inset-y-0 left-(--now) -ml-px w-px bg-foreground" />;
  const stormAt = truth.indexOf(true);
  const band = { left: `${(stormAt / rec.t.length) * 100}%`, width: `${(truth.filter(Boolean).length / rec.t.length) * 100}%` };

  return (
    <div data-testid="replay" style={{ "--now": `${((hour + 1) / rec.t.length) * 100}%` } as React.CSSProperties}>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <p className="text-4xl font-medium font-stretch-[115%]" data-testid="clock">{shortStamp(rec.t[hour])}<span className="sr-only"> UTC</span></p>
          <p className="mt-1" style={{ color: flags[hour] ? color : "var(--muted-foreground)" }}>{state}</p>
        </div>
        <dl className="grid grid-cols-3 gap-x-6 sm:gap-x-10" data-testid="so-far">
          {[[all, "hours flagged so far"], [inStorm, "inside the storm window"], [all - inStorm, "outside it"]].map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="max-w-32 text-sm text-muted-foreground">{label}</dt>
              <dd className="text-3xl font-medium sm:text-4xl">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="relative mt-5 overflow-hidden rounded-sm bg-background">
        <div className="[clip-path:inset(0_calc(100%-var(--now))_0_0)]">
          <Ribbon rec={rec} flags={flags} tolerance={tolerance} color={color} height={44} />
        </div>
        {overlay}
      </div>
      <Slider
        label="Hour of the month" min={0} max={last} value={[hour]} largeStep={24}
        valueText={`${shortStamp(rec.t[hour])} UTC. ${state}. ${all} hours flagged so far.`}
        onValueChange={(v) => jump(Array.isArray(v) ? v[0] : v)}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={play} className="min-w-28 max-sm:grow">
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          {playing ? "Pause" : hour === last ? "Play again" : "Play"}
        </Button>
        <Button variant="outline" onClick={() => jump(hour - 24)} disabled={hour === 0}>Back a day</Button>
        <Button variant="outline" onClick={() => jump(hour + 24)} disabled={hour === last}>Forward a day</Button>
        <Button variant="outline" onClick={() => jump(stormAt)}>Jump to the storm</Button>
      </div>

      <div className="mt-7 space-y-4 lg:cursor-ew-resize lg:select-none" onPointerDown={scrub} onPointerMove={scrub} data-testid="traces">
        {rows.map((r) => {
          const value = r.values[hour];
          return (
            <div key={r.key}>
              <div className="mb-1 flex items-baseline justify-between gap-4">
                <p className="text-sm text-muted-foreground">
                  {r.label}
                  <span className="max-sm:hidden">
                    {r.key === "score" ? `, cutoff ${number(cutoff, 2)}${r.unit}` : `, ${number(r.from, r.digits)} to ${number(r.to, r.digits)}`}
                  </span>
                </p>
                <p className="text-lg font-medium">
                  {value === null ? "no data" : number(value, r.digits)}{" "}
                  {value !== null && <span className="text-sm font-normal text-muted-foreground">{r.unit}</span>}
                </p>
              </div>
              <div className="relative h-16">
                <span aria-hidden className="absolute inset-y-0 bg-secondary" style={band} />
                <Trace values={r.values} from={r.from} to={r.to} step={r.key === "Kp"} cutoff={r.key === "score" ? cutoff : undefined} />
                {overlay}
              </div>
            </div>
          );
        })}
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>{day(rec.t[0])}</span>
          <span>{day(rec.t[last])}</span>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        The pale band is the storm window, {tolerance} hours either side of the catalogued peak.
        <span className="hidden lg:inline"> Drag across the charts to move through time.</span>
      </p>
    </div>
  );
}
