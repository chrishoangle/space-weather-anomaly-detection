import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Dumbbell } from "@/components/charts/dumbbell";
import { Ribbon } from "@/components/charts/ribbon";
import { LiveStatus } from "@/components/live-status";
import { Reveal, Ticker } from "@/components/motion";
import { Pipeline } from "@/components/pipeline";
import { BorderBeam } from "@/components/ui/border-beam";
import { buttonVariants } from "@/components/ui/button";
import { defaultFlags, matchedBudget, readStorms } from "@/lib/build-data";
import { DETECTORS, type DetectorKey } from "@/lib/evaluation";
import { count, day, fixed, percent } from "@/lib/format";
import results from "@/data/results.json";

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export default function Home() {
  const storms = readStorms();
  const october = storms.find((s) => s.name === "Halloween Storms")!;
  const ribbons = (["spc_cal", "if_quiet"] as DetectorKey[]).map((key) => {
    const flags = defaultFlags(october, key);
    return { key, flags, total: flags.filter(Boolean).length };
  });
  const matched = matchedBudget(storms);
  const gapBefore = mean(matched.map((r) => r.baseline - r.forest));
  const gapAfter = mean(matched.map((r) => r.matched - r.forest));
  const worst = results.configurations.find((c) => c.configuration === DETECTORS.if_quiet.published)!;

  return (
    <>
      <section className="starfield border-b">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
          <div>
            <h1 className="text-4xl leading-tight font-bold tracking-tight sm:text-5xl">
              The best-scoring detector was the worst one.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              I built a solar storm detector on {count(worst.n_samples)} hours of NASA telemetry, and an
              evaluation that caught the highest-recall model flagging nearly a third of all hours.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
                Explore the anomalies <ArrowRight aria-hidden />
              </Link>
              <Link href="/about" className={buttonVariants({ size: "lg", variant: "outline" })}>
                How it works
              </Link>
            </div>
          </div>

          <figure className="relative overflow-hidden rounded-2xl border bg-card p-5 sm:p-6">
            <p className="font-medium">October 2003, two detectors</p>
            <div className="mt-5 space-y-5">
              {ribbons.map(({ key, flags, total }) => (
                <div key={key}>
                  <div className="mb-2 flex justify-between gap-3 text-sm">
                    <span>{key === "spc_cal" ? "Simple 3σ baseline" : "Isolation Forest"}</span>
                    <span className="shrink-0 font-mono text-muted-foreground">{total} hours</span>
                  </div>
                  <Ribbon rec={october} flags={flags} tolerance={24} color={`var(--${DETECTORS[key].family})`} height={52} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between font-mono text-xs text-muted-foreground" aria-hidden>
              <span>{day(october.t[0])}</span>
              <span>{day(october.t.at(-1)!)}</span>
            </div>
            <figcaption className="mt-4 text-sm text-muted-foreground">
              Coloured bars are flagged hours. The pale band is the 48 hours around the catalogued storm.
            </figcaption>
            <BorderBeam size={120} duration={9} colorFrom="#22d3ee" colorTo="#2e4cb4" />
          </figure>
        </div>
      </section>

      <section aria-label="Headline numbers" className="border-b bg-card/40">
        <dl className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
          {[
            { value: worst.pw_recall, decimals: 3, suffix: "", label: "Recall of the forest fitted on quiet hours, the highest of four configurations" },
            { value: worst.pw_precision, decimals: 3, suffix: "", label: "Its precision, the lowest of the four" },
            { value: worst.quiet_far * 100, decimals: 1, suffix: "%", label: "Its false-alarm rate in quiet hours, also the worst" },
          ].map((s) => (
            <div key={s.label} className="flex flex-col-reverse justify-end">
              <dt className="mt-2 max-w-64 text-sm text-muted-foreground">{s.label}</dt>
              <dd className="text-4xl font-semibold"><Ticker value={s.value} decimals={s.decimals} />{s.suffix}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Reveal className="grid items-center gap-12 lg:grid-cols-[2fr_3fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Then I re-tested my own result</h2>
            <p className="mt-4 text-muted-foreground">
              At default settings the simple 3σ baseline beat Isolation Forest on precision in all five storms.
              But the two were not raising the same number of alerts, and flagging fewer hours raises precision by itself.
            </p>
            <p className="mt-4 text-muted-foreground">
              With both forced to the same alert budget, the average lead fell from{" "}
              <strong className="text-foreground">{fixed(gapBefore)}</strong> to{" "}
              <strong className="text-foreground">{fixed(gapAfter)}</strong>. With five storms, what is left is not
              statistically significant (p = 0.306).
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-5 sm:p-7">
            <Dumbbell rows={matched} />
          </div>
        </Reveal>
      </section>

      <section className="border-y bg-card/40">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight">Two detectors, scored the same way</h2>
          <div className="mt-12"><Pipeline /></div>
          <LiveStatus className="mt-12" />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-20 sm:px-6">
        <Reveal>
          <h2 className="text-3xl font-semibold tracking-tight">Why solar storms matter</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {[
              { head: "9 hours without power", body: "A geomagnetic storm collapsed the Hydro-Québec grid on 13 March 1989.", href: "https://www.hydroquebec.com/learning/notions-de-base/tempete-mars-1989.html", source: "Hydro-Québec" },
              { head: "$500M in farm losses", body: "GPS steering drifted during peak planting in the May 2024 storm, by one study’s estimate.", href: "https://www.space.com/astronomy/sun/may-2024-solar-storm-cost-usd500-million-in-damages-to-farmers-new-study-reveals", source: "Space.com on the study" },
              { head: "6× denser upper air", body: "The same storm raised drag on satellites near 400 km, and some lost altitude faster.", href: "https://arxiv.org/html/2406.08617v2", source: "Parker & Linares, 2024" },
            ].map((s) => (
              <div key={s.head}>
                <h3 className="text-xl font-semibold">{s.head}</h3>
                <p className="mt-2 text-muted-foreground">{s.body}</p>
                <a href={s.href} className="mt-2 inline-block py-1 text-sm text-primary underline underline-offset-4">{s.source}</a>
              </div>
            ))}
          </div>
          <p className="mt-12 text-muted-foreground">
            The most precise configuration reaches {percent(results.configurations[1].pw_precision)} precision, so most of its
            flagged hours are still false alarms.{" "}
            <Link href="/about#limits" className="text-primary underline underline-offset-4">Read the limitations</Link>.
          </p>
        </Reveal>
      </section>
    </>
  );
}
