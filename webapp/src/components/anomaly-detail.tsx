"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { Telemetry } from "@/components/charts/telemetry";
import { OutcomeBadge } from "@/components/outcome-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DETECTORS, type StormRecord, episodesFor, flagsFor, scoreOf, slugOf, truthMask } from "@/lib/evaluation";
import { FEATURES, OUTCOMES, fixed, hourKey, reading, shortStamp, stamp } from "@/lib/format";
import { type View, parseView, viewQuery } from "@/lib/settings";
import { useStorms } from "@/lib/use-storms";

const CONTEXT_HOURS = 48;

export function AnomalyDetail() {
  const params = useSearchParams();
  const { storms, error } = useStorms();
  const query = params.toString();
  const view = useMemo(() => parseView(new URLSearchParams(query)), [query]);
  if (error) return <p role="alert" className="rounded-xl border bg-card p-6">The detector data could not be loaded ({error}). Reload the page to try again.</p>;
  if (!storms) return <div aria-busy="true" aria-label="Loading anomaly" className="h-[60rem] animate-pulse rounded-2xl bg-card" />;
  const rec = storms.find((s) => slugOf(s) === view.storm) ?? storms[0];
  return <Detail rec={rec} view={view} at={params.get("at")} />;
}

function Detail({ rec, view, at }: { rec: StormRecord; view: View; at: string | null }) {
  const flags = useMemo(() => flagsFor(rec, view), [rec, view]);
  const episodes = useMemo(
    () => episodesFor(rec, view.detector, flags, truthMask(rec, view.tolerance)),
    [rec, view, flags],
  );
  const index = episodes.findIndex((e) => hourKey(rec.t[e.start]) === at);
  const back = `/dashboard/${viewQuery(view)}`;
  const detector = DETECTORS[view.detector];

  if (index < 0) {
    return (
      <div className="rounded-2xl border bg-card p-8">
        <h1 className="text-2xl font-semibold">No anomaly starts at that hour</h1>
        <p className="mt-2 text-muted-foreground">The link may be incomplete, or this threshold does not flag that hour.</p>
        <Link href={back} className={buttonVariants({ className: "mt-6" })}>Open the dashboard</Link>
      </div>
    );
  }

  const e = episodes[index];
  const linkTo = (i: number) => `/anomaly/${viewQuery(view, { at: hourKey(rec.t[episodes[i].start]) })}`;
  const forest = detector.family === "forest";
  // The forest exposes one opaque score, so its page shows the baseline's
  // z-scores as context and says so.
  const z = rec[forest ? "spc_kp" : (view.detector as "spc_cal" | "spc_kp")];
  const bars = rec.features.map((f) => ({ f, z: z[f][e.peak], raw: rec.raw[f][e.peak] }));
  const scale = Math.max(4, ...bars.map((b) => Math.abs(b.z ?? 0)));
  const cut = view.mode === "default" && !forest ? view.sigma : null;
  const score = scoreOf(rec, view.detector);
  const hours = Array.from({ length: e.hours }, (_, k) => e.start + k);

  return (
    <motion.div key={at} initial={{ y: 10 }} animate={{ y: 0 }} transition={{ duration: 0.3, ease: "easeOut" }} className="space-y-6">
      <div>
        <Link href={back} className="inline-flex min-h-11 items-center gap-2 text-sm text-primary"><ArrowLeft className="size-4" aria-hidden />Back to dashboard</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{stamp(rec.t[e.start])} UTC</h1>
          <OutcomeBadge outcome={e.outcome} />
        </div>
        <p className="mt-2 text-muted-foreground">
          Anomaly {index + 1} of {episodes.length} in the {rec.name} window, found by {detector.label}{" "}
          {view.mode === "budget" ? `with a ${view.budget}-hour alert budget` : forest ? "at its own threshold" : `at ${view.sigma.toFixed(1)}σ`}.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ["Duration", `${e.hours} ${e.hours === 1 ? "hour" : "hours"}`],
          ["Peak score", fixed(e.peakScore, 2)],
          ["Highest Kp", e.maxKp?.toFixed(1) ?? "no data"],
          ["Hours in storm window", `${e.stormHours} of ${e.hours}`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border bg-card p-4 sm:p-5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle><h2 className="text-lg">{forest ? "Readings at the peak" : "What set it off"}</h2></CardTitle>
            <CardDescription>
              {forest
                ? "Isolation Forest gives one score with no breakdown. These are the 3σ baseline’s z-scores for the same hour, shown for context."
                : `Distance from quiet conditions at ${shortStamp(rec.t[e.peak])}, in standard deviations.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {bars.map(({ f, z: value, raw }) => (
              <div key={f}>
                <div className="mb-1.5 flex justify-between gap-3 text-sm">
                  <span>{FEATURES[f].label} <span className="text-muted-foreground">{reading(raw, FEATURES[f].unit)}</span></span>
                  <span className="font-mono">{value == null ? "no data" : `${value > 0 ? "+" : ""}${value.toFixed(1)}σ`}</span>
                </div>
                <div className="relative h-2 rounded-full bg-background">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: f === e.driver ? "var(--spc)" : "var(--signal)" }}
                    initial={{ width: 0 }} animate={{ width: `${(Math.abs(value ?? 0) / scale) * 100}%` }}
                    transition={{ duration: 0.5, ease: "easeOut" }}
                  />
                  {cut !== null && <span className="absolute -top-1 h-4 w-0.5 bg-foreground" style={{ left: `${(cut / scale) * 100}%` }} />}
                </div>
              </div>
            ))}
            {cut !== null && <p className="text-sm text-muted-foreground">The white mark is the {cut.toFixed(1)}σ threshold.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle><h2 className="text-lg">How it was scored</h2></CardTitle></CardHeader>
          <CardContent className="space-y-3 text-muted-foreground">
            <p>{OUTCOMES[e.outcome].explain}</p>
            <p>The catalogued peak for this window is {stamp(rec.peak)} UTC, with a storm window of ±{view.tolerance} hours.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle><h2 className="text-lg">Two days either side</h2></CardTitle>
        </CardHeader>
        <CardContent>
          <Telemetry
            rec={rec} flags={flags} tolerance={view.tolerance} color={`var(--${detector.family})`}
            from={Math.max(0, e.start - CONTEXT_HOURS)} to={Math.min(rec.t.length - 1, e.end + CONTEXT_HOURS)}
            focus={[e.start, e.end]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle><h2 className="text-lg">Hour by hour</h2></CardTitle></CardHeader>
        <CardContent className="max-h-96 overflow-y-auto" tabIndex={0} role="region" aria-label="Hourly readings">
          <Table className="tabular-nums">
            <TableHeader>
              <TableRow>
                <TableHead>Hour (UTC)</TableHead>
                {rec.features.map((f) => <TableHead key={f} className="text-right">{FEATURES[f].label} ({FEATURES[f].unit})</TableHead>)}
                <TableHead className="text-right">Kp</TableHead>
                <TableHead className="text-right">Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hours.map((i) => (
                <TableRow key={i}>
                  <TableCell>{shortStamp(rec.t[i])}</TableCell>
                  {rec.features.map((f) => <TableCell key={f} className="text-right">{reading(rec.raw[f][i], "")}</TableCell>)}
                  <TableCell className="text-right">{rec.Kp[i]?.toFixed(1) ?? "no data"}</TableCell>
                  <TableCell className="text-right">{fixed(score[i] ?? NaN, 2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <nav aria-label="Anomalies" className="flex justify-between gap-3">
        {index > 0 ? <Link href={linkTo(index - 1)} className={buttonVariants({ variant: "outline" })}><ArrowLeft aria-hidden />Previous anomaly</Link> : <span />}
        {index < episodes.length - 1 && <Link href={linkTo(index + 1)} className={buttonVariants({ variant: "outline" })}>Next anomaly<ArrowRight aria-hidden /></Link>}
      </nav>
    </motion.div>
  );
}
