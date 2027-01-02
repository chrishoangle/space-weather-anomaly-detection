"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CircleHelp, RotateCcw, TriangleAlert } from "lucide-react";
import { Ribbon } from "@/components/charts/ribbon";
import { AnomalyTable } from "@/components/dashboard/anomaly-table";
import { Controls } from "@/components/dashboard/controls";
import { FlagBreakdown } from "@/components/dashboard/flag-breakdown";
import { Pick } from "@/components/dashboard/pick";
import { Replay } from "@/components/dashboard/replay";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DETECTORS, DETECTOR_KEYS, HOUR, type StormRecord, cutoffFor, episodesFor, flaggedHours, flagsFor, metricsFor, scoreOf, slugOf, truthMask } from "@/lib/evaluation";
import { count, fixed, hourKey, percent } from "@/lib/format";
import { DEFAULT_VIEW, LIMITS, type View, parseView, viewQuery } from "@/lib/settings";
import { useStorms } from "@/lib/use-storms";
import { cn } from "@/lib/utils";

const PrChart = dynamic(() => import("@/components/charts/pr-chart").then((m) => m.PrChart), {
  ssr: false,
  loading: () => <div className="h-80" />,
});

export function Dashboard() {
  const { storms, error } = useStorms();
  if (error) {
    return <p role="alert" className="rounded-xl border bg-card p-6">The detector data could not be loaded ({error}). Reload the page to try again.</p>;
  }
  if (!storms) return <DashboardLoading />;
  return <Loaded storms={storms} />;
}

export function DashboardLoading() {
  return <div aria-busy="true" aria-label="Loading detector data" className="h-[70rem] rounded-xl bg-card" />;
}

const peakHour = (rec: StormRecord) => Math.round((rec.peak - rec.t[0]) / HOUR);

function Loaded({ storms }: { storms: StormRecord[] }) {
  const params = useSearchParams();
  const [view, setView] = useState<View>(() => parseView(new URLSearchParams(params.toString())));
  const [playing, setPlaying] = useState(false);
  const change = useCallback((patch: Partial<View>) => setView((old) => ({ ...old, ...patch })), []);
  const onHour = useCallback((hour: number) => change({ hour }), [change]);

  // The address keeps the view, so a link or Back returns to it. It waits for
  // things to settle, because browsers limit how often a page may rewrite it.
  // Rewriting it while a link is opening would cancel that link, so a click
  // writes it first and drops the wait.
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveAddress = useCallback(() => {
    clearTimeout(waiting.current);
    const address = `${window.location.pathname}${viewQuery(view)}`;
    if (address !== window.location.pathname + window.location.search) window.history.replaceState(null, "", address);
  }, [view]);
  useEffect(() => {
    if (playing) return;
    waiting.current = setTimeout(saveAddress, 150);
    return () => clearTimeout(waiting.current);
  }, [saveAddress, playing]);

  const rec = storms.find((s) => slugOf(s) === view.storm) ?? storms[0];
  const hour = view.hour < 0 ? peakHour(rec) : Math.min(rec.t.length - 1, view.hour);
  const { detector, mode, sigma, budget, tolerance } = view;
  // Everything but the hour. It keeps its identity while the replay runs, so
  // the whole-month scores are not worked out again on every frame.
  const settings = useMemo<View>(
    () => ({ storm: slugOf(rec), detector, mode, sigma, budget, tolerance, hour: DEFAULT_VIEW.hour }),
    [rec, detector, mode, sigma, budget, tolerance],
  );
  const truth = useMemo(() => truthMask(rec, tolerance), [rec, tolerance]);
  const flags = useMemo(() => flagsFor(rec, settings), [rec, settings]);
  const cutoff = useMemo(() => cutoffFor(rec, settings), [rec, settings]);

  return (
    <div className="space-y-14" onClickCapture={(event) => (event.target as Element).closest("a") && saveAddress()}>
      <section aria-label="Replay" className="rounded-xl bg-card p-4 sm:p-6">
        <div className="mb-6 grid gap-4 border-b pb-6 sm:grid-cols-2">
          <Pick
            label="Storm" value={settings.storm} onChange={(storm) => change({ storm, hour: DEFAULT_VIEW.hour })}
            items={storms.map((s) => ({ value: slugOf(s), label: `${s.name}${/\d{4}/.test(s.name) ? "" : ` ${new Date(s.peak * 1000).getUTCFullYear()}`}` }))}
          />
          <Pick
            label="Detector" value={detector} onChange={(next) => change({ detector: next })}
            items={DETECTOR_KEYS.map((key) => ({ value: key, label: DETECTORS[key].label }))}
          />
        </div>
        <Replay
          key={settings.storm} rec={rec} detector={detector} flags={flags} truth={truth} tolerance={tolerance}
          cutoff={cutoff} hour={hour} onHour={onHour} onPlaying={setPlaying}
        />
      </section>
      <Scores rec={rec} view={settings} flags={flags} truth={truth} onChange={change} />
      <Alerts rec={rec} view={settings} flags={flags} truth={truth} hour={useDeferredValue(hour)} />
      <Comparison rec={rec} view={settings} flags={flags} truth={truth} onChange={change} />
    </div>
  );
}

interface Part { rec: StormRecord; view: View; flags: boolean[]; truth: boolean[] }

/** Alerts up to the replay hour. Later hours are masked first, so an alert still under way shows only what was known by then. */
const Alerts = memo(function Alerts({ rec, view, flags, truth, hour }: Part & { hour: number }) {
  const rows = useMemo(
    () =>
      episodesFor(rec, view.detector, flags.map((on, i) => on && i <= hour), truth).map((e) => ({
        ...e,
        time: rec.t[e.start],
        href: `/anomaly/${viewQuery({ ...view, hour }, { at: hourKey(rec.t[e.start]) })}`,
      })),
    [rec, view, flags, truth, hour],
  );
  return (
    <section>
      <h2 className="text-2xl font-medium">Alerts so far</h2>
      <p className="mt-1 mb-4 text-muted-foreground">Each is an unbroken run of flagged hours. Open one to see what set it off.</p>
      <AnomalyTable key={`${view.storm}-${view.detector}`} rows={rows} ahead={hour < rec.t.length - 1} />
    </section>
  );
});

const Scores = memo(function Scores({ rec, view, flags, truth, onChange }: Part & { onChange: (patch: Partial<View>) => void }) {
  const metrics = useMemo(() => metricsFor(rec, flags, truth), [rec, flags, truth]);
  const counts = useMemo(() => flaggedHours(rec, flags, truth), [rec, flags, truth]);
  // The published operating point for this storm and detector, so a moved
  // slider always has something to be compared with.
  const standard = useMemo(() => {
    const base = { ...DEFAULT_VIEW, detector: view.detector };
    return metricsFor(rec, flagsFor(rec, base), truthMask(rec, base.tolerance));
  }, [rec, view.detector]);
  const moved =
    view.tolerance !== DEFAULT_VIEW.tolerance || view.mode === "budget" ||
    (DETECTORS[view.detector].family === "spc" && view.sigma !== DEFAULT_VIEW.sigma);

  const unscored = useMemo(() => {
    const score = scoreOf(rec, view.detector);
    return truth.filter((storm, i) => storm && score[i] === null).length;
  }, [rec, view.detector, truth]);
  const alerts = flags.filter((on, i) => on && !flags[i - 1]).length;
  const tiles = [
    { label: "Precision", value: fixed(metrics.precision), was: fixed(standard.precision), note: `${metrics.tp} of ${metrics.flagged} flagged hours were in the storm window` },
    { label: "Recall", value: fixed(metrics.recall), was: fixed(standard.recall), note: `${metrics.tp} of ${metrics.tp + metrics.fn} storm hours caught, at ±${view.tolerance}\u00a0h` },
    { label: "Quiet false alarms", value: percent(metrics.quietRate), was: percent(standard.quietRate), note: `${metrics.quietFlagged} of ${metrics.quiet} hours with Kp below 3, in or out of the storm window` },
    { label: "Hours flagged", value: count(metrics.flagged), was: count(standard.flagged), note: `${percent(metrics.flagged / metrics.n)} of the month, in ${alerts} alerts` },
  ];

  return (
    <section className="space-y-8">
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[1fr_2fr]">
        <div>
          <h2 className="mb-5 text-2xl font-medium">The whole month, scored</h2>
          <Controls view={view} onChange={onChange} />
          {moved && (
            <Button variant="outline" className="mt-4" onClick={() => onChange({ mode: DEFAULT_VIEW.mode, sigma: DEFAULT_VIEW.sigma, budget: DEFAULT_VIEW.budget, tolerance: DEFAULT_VIEW.tolerance })}><RotateCcw aria-hidden />Reset settings</Button>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-7" data-testid="metrics">
        {tiles.map((t) => (
          <div key={t.label}>
            <dt className="text-sm text-muted-foreground">{t.label}</dt>
            <dd className="mt-1 text-4xl font-medium font-stretch-[112%]">{t.value}</dd>
            <dd className="mt-1 text-sm text-muted-foreground">{t.note}</dd>
            {moved && <dd className="mt-2 text-sm">Default settings: {t.was}</dd>}
          </div>
        ))}
        </dl>
      </div>

      {unscored > 0 && (
        <p className="flex gap-3 rounded-xl border border-warn/40 bg-card p-4 text-sm" data-testid="unscored">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
          <span>
            Isolation Forest could not score {unscored} of the {metrics.tp + metrics.fn} storm hours, because a reading was
            missing. They count as misses here, so its recall looks worse than it might be with complete data.
          </span>
        </p>
      )}

      <FlagBreakdown counts={counts} metrics={metrics} />
    </section>
  );
});

const Comparison = memo(function Comparison({ rec, view, flags, truth, onChange }: Part & { onChange: (patch: Partial<View>) => void }) {
  const metrics = useMemo(() => metricsFor(rec, flags, truth), [rec, flags, truth]);
  const compared = useMemo(
    () =>
      DETECTOR_KEYS.map((key) => {
        const f = flagsFor(rec, { ...view, detector: key });
        return { key, flags: f, metrics: metricsFor(rec, f, truth) };
      }),
    [rec, view, truth],
  );
  return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle><h2 className="text-lg">Compare detectors</h2></CardTitle>
            <CardDescription>
              {view.mode === "budget"
                ? `Each flags ${view.budget} hours, so the scores are directly comparable.`
                : "Each uses its own cutoff, so they flag different amounts."}{" "}
              Select one to switch to it.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {compared.map(({ key, flags: f, metrics: m }) => (
              <button
                key={key} type="button" aria-pressed={key === view.detector} onClick={() => onChange({ detector: key })}
                className={cn(
                  "block w-full cursor-pointer rounded-xl border border-transparent p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring",
                  key === view.detector && "border-input bg-muted/60",
                )}
              >
                <span className="mb-2 flex justify-between gap-3 text-sm">
                  <span className="font-medium">{DETECTORS[key].label}</span>
                  <span className="shrink-0 text-muted-foreground">{m.flagged} h</span>
                </span>
                <Ribbon rec={rec} flags={f} tolerance={view.tolerance} color={`var(--${DETECTORS[key].family})`} height={28} />
                <span className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                  <span>Precision <strong className="font-medium text-foreground">{fixed(m.precision)}</strong></span>
                  <span>Recall <strong className="font-medium text-foreground">{fixed(m.recall)}</strong></span>
                  <span>Quiet <strong className="font-medium text-foreground">{percent(m.quietRate)}</strong></span>
                </span>
              </button>
            ))}
            {view.mode === "default" && (
              <Button variant="outline" className="w-full" onClick={() => onChange({ mode: "budget", budget: Math.min(LIMITS.budget.max, Math.max(LIMITS.budget.min, Math.round(metrics.flagged / 10) * 10)) })}>
                Give all four the same alert budget
              </Button>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle><h2 className="text-lg">Precision against recall</h2></CardTitle>
            <CardDescription>Every possible cutoff, from flagging one hour to flagging every hour the detector can score.</CardDescription>
          </CardHeader>
          <CardContent>
            <PrChart rec={rec} detector={view.detector} truth={truth} now={metrics} />
            <p className="mt-4 text-sm text-muted-foreground">
              Accuracy is left out on purpose. Never flagging anything would be right {percent((metrics.fp + metrics.tn) / metrics.n, 0)} of the time here.
            </p>
          </CardContent>
        </Card>
      </div>
  );
});

export function Glossary() {
  const terms = [
    ["Detector", "Each one learns what normal looks like from the hours in its name: the first half of the month, the quiet hours, or every hour."],
    ["Threshold (σ)", "How many standard deviations from quiet conditions a reading must be before the baseline flags it."],
    ["Alert budget", "Flag exactly this many hours, taking the highest scores first. It lets two detectors be compared fairly."],
    ["Storm window", "Hours this close to the catalogued storm peak count as storm hours. A wider window changes the scores without changing the detector."],
    ["Kp", "A 0 to 9 index of how disturbed Earth’s magnetic field is. Below 3 is quiet, and 5 or more is a storm."],
    ["Peak score", "The largest z-score in the anomaly for the baseline, or the forest’s anomaly score. The two scales are not comparable."],
  ];
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}><CircleHelp aria-hidden />What these mean</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>What these mean</DialogTitle>
          <DialogDescription>The terms used on this dashboard.</DialogDescription>
        </DialogHeader>
        <dl className="space-y-3">
          {terms.map(([term, text]) => (
            <div key={term}><dt className="font-medium">{term}</dt><dd className="text-muted-foreground">{text}</dd></div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
