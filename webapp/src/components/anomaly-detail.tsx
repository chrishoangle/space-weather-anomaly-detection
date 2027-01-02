"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DETECTORS, type Feature, type StormRecord, episodesFor, flagsFor, scoreOf, slugOf, truthMask } from "@/lib/evaluation";
import { FEATURES, OUTCOMES, fixed, hourKey, reading, shortStamp, stamp } from "@/lib/format";
import { type View, parseView, viewQuery } from "@/lib/settings";
import { useStorms } from "@/lib/use-storms";

const Telemetry = dynamic(() => import("@/components/charts/telemetry").then((m) => m.Telemetry), {
  ssr: false,
  loading: () => <div className="h-207 sm:h-186 lg:h-180" />,
});

const CONTEXT_HOURS = 48;
const CAUSE: Record<Feature, string> = {
  speed: "solar wind speed", density: "proton density", temperature: "proton temperature", imf_magnitude: "the magnetic field",
};

export function AnomalyDetail() {
  const params = useSearchParams();
  const { storms, error } = useStorms();
  const query = params.toString();
  const view = useMemo(() => parseView(new URLSearchParams(query)), [query]);
  if (error) return <p role="alert" className="rounded-xl border bg-card p-6">The detector data could not be loaded ({error}). Reload the page to try again.</p>;
  if (!storms) return <AnomalyLoading />;
  const rec = storms.find((s) => slugOf(s) === view.storm) ?? storms[0];
  return <Detail rec={rec} view={view} at={params.get("at")} />;
}

export function AnomalyLoading() {
  return <div aria-busy="true" aria-label="Loading alert" className="h-[120rem] rounded-xl bg-card" />;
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
      <div className="rounded-xl border bg-card p-8">
        <h1 className="text-2xl font-semibold">No alert starts at that hour</h1>
        <p className="mt-2 text-muted-foreground">The link may be incomplete, or this cutoff does not flag that hour.</p>
        <Link href={back} className={buttonVariants({ className: "mt-6" })}>Open the replay</Link>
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

  const from = forest ? "Isolation Forest" : "the 3σ baseline";
  const length = `${e.hours} ${e.hours === 1 ? "hour" : "hours"}`;
  const sigmas = (v: number) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Math.abs(v).toFixed(1)}σ`;

  return (
    <div className="space-y-14">
      <div>
        <Link href={back} className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4"><ArrowLeft className="size-4" aria-hidden />Back to the replay</Link>
        <h1 className="mt-3 max-w-3xl text-4xl leading-[1.08] font-medium tracking-tight font-stretch-[115%] sm:text-5xl">
          {length} of alerts{e.driver ? `, set off by ${CAUSE[e.driver]}` : ` from ${from}`}
        </h1>
        <p className="mt-4 max-w-3xl text-lg text-muted-foreground">
          From {shortStamp(rec.t[e.start])} to {stamp(rec.t[e.end])} UTC. Alert {index + 1} of {episodes.length} this month
          from {from}, {DETECTORS[view.detector].label.split(", ")[1]} as reference,{" "}
          {view.mode === "budget" ? `with a budget of ${view.budget} hours` : forest ? "at its own cutoff" : `at ${view.sigma.toFixed(1)}σ`}.
        </p>
        <dl className="mt-9 grid grid-cols-2 gap-x-8 gap-y-6 lg:grid-cols-4">
          {[
            ["Result", OUTCOMES[e.outcome].label],
            ["Inside the storm window", `${e.stormHours} of ${length}`],
            ["Highest Kp", e.maxKp?.toFixed(1) ?? "no data"],
            forest ? ["Highest score", fixed(e.peakScore, 2)] : ["Furthest from quiet", `${e.peakScore.toFixed(1)}σ`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-2xl font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 max-w-3xl text-muted-foreground">{OUTCOMES[e.outcome].explain}</p>
      </div>

      <section className="grid gap-x-14 gap-y-6 lg:grid-cols-[2fr_3fr]">
        <div>
          <h2 className="text-2xl font-medium">{forest ? "Readings at the peak" : "What set it off"}</h2>
          <p className="mt-2 text-muted-foreground">
            {forest
              ? `Isolation Forest gives one score and no reason. For context, this is how far the 3σ baseline puts each reading from quiet conditions at ${shortStamp(rec.t[e.peak])}.`
              : `How far each reading was from quiet conditions at ${shortStamp(rec.t[e.peak])}, when the score was highest.`}
            {cut !== null && ` Past the upright mark, ${cut.toFixed(1)}σ, the hour is flagged.`}
          </p>
        </div>
        <div className="space-y-5">
          {bars.map(({ f, z: value, raw }) => (
            <div key={f}>
              <div className="mb-1.5 flex justify-between gap-3">
                <span>{FEATURES[f].label} <span className="text-muted-foreground">{reading(raw, FEATURES[f].unit)}</span></span>
                <span className="font-medium">{value == null ? "no data" : sigmas(value)}</span>
              </div>
              <div className="relative h-2.5 bg-card">
                <div className={f === e.driver ? "h-full bg-spc" : "h-full bg-signal"} style={{ width: `${(Math.abs(value ?? 0) / scale) * 100}%` }} />
                {cut !== null && <span className="absolute -inset-y-1 w-0.5 bg-foreground ring-2 ring-background" style={{ left: `${(cut / scale) * 100}%` }} />}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-medium">Two days either side</h2>
        <Telemetry
          rec={rec} flags={flags} tolerance={view.tolerance} color={`var(--${detector.family})`}
          from={Math.max(0, e.start - CONTEXT_HOURS)} to={Math.min(rec.t.length - 1, e.end + CONTEXT_HOURS)}
          focus={[e.start, e.end]}
        />
        <p className="mt-3 text-sm text-muted-foreground">The catalogue puts this storm’s peak at {stamp(rec.peak)} UTC.</p>
      </section>

      <section>
        <h2 className="mb-3 text-2xl font-medium">Hour by hour</h2>
        <div className="max-h-96 overflow-y-auto focus-visible:outline-2 focus-visible:outline-ring" tabIndex={0} role="region" aria-label="Hourly readings">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hour (UTC)</TableHead>
                {rec.features.map((f) => <TableHead key={f} className="text-right">{FEATURES[f].label} ({FEATURES[f].unit})</TableHead>)}
                <TableHead className="text-right">Kp</TableHead>
                <TableHead className="text-right">Score{forest ? "" : " (σ)"}</TableHead>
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
        </div>
      </section>

      <nav aria-label="Alerts" className="flex justify-between gap-3">
        {index > 0 ? <Link href={linkTo(index - 1)} className={buttonVariants({ variant: "outline" })}>Previous alert</Link> : <span />}
        {index < episodes.length - 1 && <Link href={linkTo(index + 1)} className={buttonVariants({ variant: "outline" })}>Next alert</Link>}
      </nav>
    </div>
  );
}
