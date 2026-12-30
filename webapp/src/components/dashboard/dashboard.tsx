"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { CircleHelp, RotateCcw, TriangleAlert } from "lucide-react";
import { PrChart } from "@/components/charts/pr-chart";
import { Ribbon } from "@/components/charts/ribbon";
import { StormChart } from "@/components/charts/storm-chart";
import { AnomalyTable } from "@/components/dashboard/anomaly-table";
import { Controls } from "@/components/dashboard/controls";
import { FlagBreakdown } from "@/components/dashboard/flag-breakdown";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DETECTORS, DETECTOR_KEYS, type Episode, type StormRecord, cutoffFor, episodesFor, flaggedHours, flagsFor, metricsFor, scoreOf, slugOf, truthMask } from "@/lib/evaluation";
import { count, day, fixed, hourKey, percent } from "@/lib/format";
import { DEFAULT_VIEW, LIMITS, type View, parseView, viewQuery } from "@/lib/settings";
import { useStorms } from "@/lib/use-storms";
import { cn } from "@/lib/utils";

export function Dashboard() {
  const { storms, error } = useStorms();
  if (error) {
    return <p role="alert" className="rounded-xl border bg-card p-6">The detector data could not be loaded ({error}). Reload the page to try again.</p>;
  }
  if (!storms) return <div aria-busy="true" aria-label="Loading detector data" className="h-[70rem] animate-pulse rounded-2xl bg-card" />;
  return <Loaded storms={storms} />;
}

function Loaded({ storms }: { storms: StormRecord[] }) {
  const params = useSearchParams();
  const [view, setView] = useState<View>(() => parseView(new URLSearchParams(params.toString())));
  const change = useCallback((patch: Partial<View>) => {
    setView((old) => {
      const next = { ...old, ...patch };
      // Replace, so dragging a slider does not fill the history.
      queueMicrotask(() => window.history.replaceState(null, "", `${window.location.pathname}${viewQuery(next)}`));
      return next;
    });
  }, []);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Anomaly dashboard</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Move the cutoff and watch what each detector catches, and what it gets wrong.</p>
        </div>
        <div className="flex gap-2">
          {viewQuery({ ...view, storm: DEFAULT_VIEW.storm }) !== "" && (
            <Button variant="outline" onClick={() => change({ ...DEFAULT_VIEW, storm: view.storm })}><RotateCcw aria-hidden />Reset settings</Button>
          )}
          <Glossary />
        </div>
      </div>
      <Controls storms={storms} view={view} onChange={change} />
      <Results storms={storms} view={useDeferredValue(view)} onChange={change} />
    </div>
  );
}

function Results({ storms, view, onChange }: { storms: StormRecord[]; view: View; onChange: (patch: Partial<View>) => void }) {
  const router = useRouter();
  const rec = storms.find((s) => slugOf(s) === view.storm) ?? storms[0];

  const truth = useMemo(() => truthMask(rec, view.tolerance), [rec, view.tolerance]);
  const flags = useMemo(() => flagsFor(rec, view), [rec, view]);
  const metrics = useMemo(() => metricsFor(rec, flags, truth), [rec, flags, truth]);
  const counts = useMemo(() => flaggedHours(rec, flags, truth), [rec, flags, truth]);
  const rows = useMemo(
    () =>
      episodesFor(rec, view.detector, flags, truth).map((e) => ({
        ...e,
        time: rec.t[e.start],
        href: `/anomaly/${viewQuery(view, { at: hourKey(rec.t[e.start]) })}`,
      })),
    [rec, view, flags, truth],
  );
  const compared = useMemo(
    () =>
      DETECTOR_KEYS.map((key) => {
        const f = flagsFor(rec, { ...view, detector: key });
        return { key, flags: f, metrics: metricsFor(rec, f, truth) };
      }),
    [rec, view, truth],
  );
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
  const select = useCallback(
    (episode: Episode) => router.push(`/anomaly/${viewQuery(view, { at: hourKey(rec.t[episode.start]) })}`),
    [router, view, rec],
  );

  const tiles = [
    { label: "Precision", value: fixed(metrics.precision), was: fixed(standard.precision), note: `${metrics.tp} of ${metrics.flagged} flagged hours were in the storm window` },
    { label: "Recall", value: fixed(metrics.recall), was: fixed(standard.recall), note: `${metrics.tp} of ${metrics.tp + metrics.fn} storm hours caught, at ±${view.tolerance}\u00a0h` },
    { label: "Quiet false alarms", value: percent(metrics.quietRate), was: percent(standard.quietRate), note: `${metrics.quietFlagged} of ${metrics.quiet} hours with Kp below 3, in or out of the storm window` },
    { label: "Hours flagged", value: count(metrics.flagged), was: count(standard.flagged), note: `${percent(metrics.flagged / metrics.n)} of the month, in ${rows.length} anomalies` },
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="metrics">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl border bg-card p-4 sm:p-5">
            <dt className="text-sm text-muted-foreground">{t.label}</dt>
            <dd className="mt-1 text-3xl font-semibold">{t.value}</dd>
            <dd className="mt-1 text-sm text-muted-foreground">{t.note}</dd>
            {moved && <dd className="mt-2 text-sm">Default settings: {t.was}</dd>}
          </div>
        ))}
      </dl>

      {unscored > 0 && (
        <p className="flex gap-3 rounded-2xl border border-warn/40 bg-card p-4 text-sm" data-testid="unscored">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
          <span>
            Isolation Forest could not score {unscored} of the {metrics.tp + metrics.fn} storm hours, because a reading was
            missing. They count as misses here, so its recall looks worse than it might be with complete data.
          </span>
        </p>
      )}

      <FlagBreakdown counts={counts} metrics={metrics} />

      <Card>
        <CardHeader>
          <CardTitle><h2 className="text-lg">{rec.name}, {day(rec.t[0])} to {day(rec.t.at(-1)!)} {new Date(rec.peak * 1000).getUTCFullYear()}</h2></CardTitle>
          <CardDescription>Hours that reach the cutoff are flagged. Select one to open it. Gaps are missing readings.</CardDescription>
        </CardHeader>
        <CardContent>
          <StormChart
            key={rec.name} rec={rec} detector={view.detector} flags={flags} episodes={rows}
            cutoff={cutoffFor(rec, view)} tolerance={view.tolerance} onSelect={select}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle><h2 className="text-lg">Anomalies</h2></CardTitle>
          <CardDescription>Each row is an unbroken run of flagged hours.</CardDescription>
        </CardHeader>
        <CardContent><AnomalyTable key={`${view.storm}-${view.detector}`} rows={rows} /></CardContent>
      </Card>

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
    </>
  );
}

function Glossary() {
  const terms = [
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
