import type { Metadata } from "next";
import { ToleranceChart } from "@/components/charts/tolerance-chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readStorms } from "@/lib/build-data";
import { DETECTORS, DETECTOR_KEYS, truthMask } from "@/lib/evaluation";
import { count, fixed, percent } from "@/lib/format";
import { REPO } from "@/lib/site";
import results from "@/data/results.json";

export const metadata: Metadata = {
  title: "About",
  description: "How the detectors work, how they are scored, what failed, and what the results cannot show.",
};

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

function tolerance(metric: "precision" | "recall") {
  const at = (hours: number, configuration: string) =>
    mean(results.tolerance.filter((r) => r.tolerance_h === hours && r.configuration === configuration).map((r) => r[metric]));
  return [...new Set(results.tolerance.map((r) => r.tolerance_h))].map((hours) => ({
    hours, spc: at(hours, "SPC 3 sigma"), forest: at(hours, "Isolation Forest"),
  }));
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-14 scroll-mt-20">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-4 space-y-4 leading-7 text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

const link = "text-primary underline underline-offset-4";

export default function Page() {
  const heldout = (configuration: string, mode: string) =>
    results.heldout.find((r) => r.configuration === configuration && r.threshold_mode === mode)!;
  const held = heldout("SPC held-out", "matched budget");
  const inSample = heldout("SPC in-sample", "matched budget");

  const october = readStorms().find((s) => s.name === "Halloween Storms")!;
  const inStorm = truthMask(october, 24);
  const stormHours = inStorm.filter(Boolean).length;
  const unscored = inStorm.filter((storm, i) => storm && october.if_all_score[i] === null).length;

  return (
    <article className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
      <h1 className="text-4xl font-semibold tracking-tight">About this project</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Can an anomaly detector flag solar storms without crying wolf, and does machine learning do it better than a
        simple statistical rule?
      </p>

      <Section title="The problem">
        <p>
          The Sun sends out a constant stream of charged particles called the solar wind. Sometimes it throws out a
          coronal mass ejection, a huge cloud of magnetised plasma. When one reaches Earth it shakes the planet’s
          magnetic field, which can disrupt power grids, GPS and satellites.
        </p>
        <p>
          The disturbance is measured by <strong>Kp</strong>, an index from 0 to 9. Below 3 is quiet, and 5 or more is a
          geomagnetic storm. Storm hours are rare, so the usual ways of scoring a model can mislead.
        </p>
      </Section>

      <Section title="The data">
        <p>
          The project uses {count(results.configurations[0].n_samples)} hourly records from NASA’s OMNI2 archive. They cover
          five months, each containing one major storm: Bastille Day 2000, Halloween 2003, St. Patrick’s Day 2015,
          September 2017 and Gannon 2024.
        </p>
        <p>The detectors see four measurements: solar wind speed, proton density, proton temperature and magnetic field strength. Kp is never a detector input. Two configurations use it to choose their quiet training hours, and it also defines quiet time for scoring.</p>
      </Section>

      <Section title="The two detectors">
        <p>
          <strong>Statistical process control (SPC)</strong> learns the mean and spread of each measurement during a quiet
          reference period. It flags any hour where at least one measurement is more than three standard deviations away.
          It can also say which measurement caused the alert.
        </p>
        <p>
          <strong>Isolation Forest</strong> builds 300 random trees that split the data. Unusual hours take fewer splits to
          separate, so they score higher. It can catch odd combinations of normal-looking readings, but it returns a single
          score with no explanation.
        </p>
        <p>Each detector was fitted two ways, giving four configurations. The forest’s contamination setting stayed on automatic, because tuning it to the real storm rate would leak the answer.</p>
      </Section>

      <Section title="The results">
        <p>Every configuration caught all five storms, so event recall cannot separate them. Precision and false alarms can. Storm hours here are those within 24 hours of the peak.</p>
        <div className="rounded-xl border bg-card p-3">
          <Table className="tabular-nums">
            <TableHeader>
              <TableRow><TableHead>Configuration</TableHead><TableHead className="text-right">Precision</TableHead><TableHead className="text-right">Recall</TableHead><TableHead className="text-right">Quiet false alarms</TableHead><TableHead className="text-right">Hours flagged</TableHead></TableRow>
            </TableHeader>
            <TableBody className="text-foreground">
              {DETECTOR_KEYS.map((key) => {
                const r = results.configurations.find((c) => c.configuration === DETECTORS[key].published)!;
                return (
                  <TableRow key={key}>
                    <TableCell>{DETECTORS[key].label}</TableCell>
                    <TableCell className="text-right">{fixed(r.pw_precision)}</TableCell>
                    <TableCell className="text-right">{fixed(r.pw_recall)}</TableCell>
                    <TableCell className="text-right">{percent(r.quiet_far)}</TableCell>
                    <TableCell className="text-right">{count(r.flagged)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <p>Precision, recall and false-alarm rates are averages across the five storms. The last row shows the trap: the highest recall in the table comes from flagging almost a third of all hours.</p>
      </Section>

      <Section title="Checking whether the comparison was fair">
        <p>
          <strong>Same number of alerts.</strong> The baseline flagged fewer hours than the forest, which raises precision by
          itself. With both held to the same number of alerts, the baseline’s average lead fell from 0.141 (p = 0.013) to 0.048
          (p = 0.306). About two thirds of the original advantage came from the threshold, not the detector.
        </p>
        <p>
          <strong>Storms it had not seen.</strong> I then built the quiet reference from the other four storms and scored the
          fifth. At a matched budget, precision was {fixed(held.precision)}, compared with {fixed(inSample.precision)} when the
          reference came from the same month. The baseline still led the forest, but not significantly.
        </p>
        <p><strong>Different storm windows.</strong> Widening the window that counts as &ldquo;storm&rdquo; changes both scores without changing either detector. The baseline’s precision lead closes at about 36 hours.</p>
        <div className="grid gap-6 rounded-xl border bg-card p-4 text-foreground sm:grid-cols-2">
          <ul className="flex flex-wrap gap-5 text-sm text-muted-foreground sm:col-span-2">
            <li className="flex items-center gap-2"><i className="h-0.5 w-5 bg-spc" />SPC, Kp&lt;3</li>
            <li className="flex items-center gap-2"><i className="h-0.5 w-5 bg-forest" />Isolation Forest, all data</li>
          </ul>
          <ToleranceChart title="Precision" data={tolerance("precision")} />
          <ToleranceChart title="Recall" data={tolerance("recall")} />
        </div>
      </Section>

      <Section title="A hypothesis that failed">
        <p>
          Isolation Forest did worst in October 2003, when 54% of hours were disturbed. The obvious explanation was that a
          model which treats &ldquo;rare&rdquo; as &ldquo;abnormal&rdquo; struggles when storms stop being rare.
        </p>
        <p>
          I tested that across all five months and the data did not support it (Spearman r = −0.10, p = 0.87). It may still be
          true, but five storms cannot show it, so I don’t claim it.
        </p>
        <p>
          Missing data is another likely factor. In {unscored} of the {stormHours} storm hours that month, at least one
          instrument reported nothing. Isolation Forest cannot score an incomplete hour, while the baseline can still use
          whatever readings remain.
        </p>
      </Section>

      <Section id="limits" title="Limitations">
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Five storms is a small sample.</strong> It is too few to prove a modest difference between detectors.</li>
          <li><strong>Missing readings favour the baseline.</strong> Any hour with a gap counts as &ldquo;not flagged&rdquo; for the forest, even during a storm.</li>
          <li><strong>The storm list is incomplete.</strong> It names one storm per month, so other real storms count as false alarms. Precision is a lower bound.</li>
          <li><strong>Neighbouring hours are not independent.</strong> The {count(results.configurations[0].n_samples)} hours carry about as much information as 51 independent ones.</li>
          <li><strong>A key measurement is missing.</strong> The north-south direction of the magnetic field (Bz) controls how strongly a storm couples to Earth. It is not in these results.</li>
          <li><strong>Warning time is not measured.</strong> The catalogue does not yet include storm onset times.</li>
        </ul>
        <p>This is a study of method, not a forecasting tool. For real alerts, use <a className={link} href="https://www.swpc.noaa.gov/">NOAA SWPC</a>.</p>
      </Section>

      <Section title="How it is built">
        <p>
          The Python code loads the data, fits the detectors and writes the scores to a file. This site is a static Next.js app
          that reads that file and rescores it in the browser, so it needs no server. An automated test checks the
          browser’s results against the Python ones for 210 combinations of storm, detector, threshold and window.
        </p>
        <p>
          A daily GitHub Actions job scores live NOAA data. If the feed is stale or missing it reports &ldquo;unknown&rdquo;,
          because a monitor that says all clear when its data stopped is worse than none.
        </p>
        <p>
          Read the <a className={link} href={`${REPO}/blob/main/RESULTS.md`}>full results</a>, the{" "}
          <a className={link} href={`${REPO}/blob/main/docs/METHODOLOGICAL_REVIEW.md`}>review of my own methods</a>, or the{" "}
          <a className={link} href={REPO}>source code</a>.
        </p>
      </Section>
    </article>
  );
}
