import type { Metadata } from "next";
import { ToleranceChart } from "@/components/charts/tolerance-chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readStorms } from "@/lib/build-data";
import { DETECTORS, DETECTOR_KEYS, truthMask } from "@/lib/evaluation";
import { count, fixed, percent } from "@/lib/format";
import { REPO } from "@/lib/site";
import results from "@/data/results.json";

export const metadata: Metadata = {
  title: "Method",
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

const SECTIONS = {
  problem: "The problem",
  data: "The data",
  anomaly: "What counts as an anomaly",
  results: "The results",
  fair: "Was the comparison fair?",
  failed: "A hypothesis that failed",
  limits: "Limitations",
  built: "How it is built",
};

function Section({ id, children }: { id: keyof typeof SECTIONS; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 not-first:mt-14">
      <h2 className="text-2xl font-medium">{SECTIONS[id]}</h2>
      <div className="mt-3 space-y-4 leading-7 text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

const link = "text-primary underline underline-offset-4";

export default function Page() {
  const heldout = (configuration: string, mode: string) =>
    results.heldout.find((r) => r.configuration === configuration && r.threshold_mode === mode)!;
  const held = heldout("SPC held-out", "matched budget");
  const inSample = heldout("SPC in-sample", "matched budget");

  const storms = readStorms();
  const october = storms.find((s) => s.name === "Halloween Storms")!;
  const inStorm = truthMask(october, 24);
  const stormHours = inStorm.filter(Boolean).length;
  const unscored = inStorm.filter((storm, i) => storm && october.if_all_score[i] === null).length;

  const hours = results.configurations[0].n_samples;
  const nearPeak = storms.reduce((n, s) => n + truthMask(s, 24).filter(Boolean).length, 0);

  return (
    <article className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <h1 className="max-w-3xl text-4xl leading-[1.08] font-medium tracking-tight font-stretch-[115%] sm:text-5xl">
        Can a detector flag solar storms without crying wolf?
      </h1>
      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[13rem_minmax(0,45rem)]">
        <nav aria-label="On this page" className="self-start text-sm max-lg:columns-2 lg:sticky lg:top-24">
          {Object.entries(SECTIONS).map(([id, title]) => (
            <a key={id} href={`#${id}`} className="flex min-h-10 items-center text-muted-foreground transition-colors hover:text-foreground">{title}</a>
          ))}
        </nav>
        <div>
          <Section id="problem">
            <p>
              The Sun sends out a constant stream of charged particles, the solar wind. Sometimes it throws out a huge
              cloud of magnetised plasma. When one reaches Earth it shakes the magnetic field, which can disrupt power
              grids, GPS and satellites.
            </p>
            <p><strong>Kp</strong> measures the disturbance from 0 to 9. Below 3 is quiet, and 5 or more is a storm.</p>
          </Section>

          <Section id="data">
            <p>
              {count(hours)} hourly records from NASA’s OMNI2 archive cover five months, each with one major storm:
              Bastille Day 2000, Halloween 2003, St. Patrick’s Day 2015, September 2017 and Gannon 2024. About{" "}
              {percent(nearPeak / hours)} of those hours fall within 24 hours of a storm peak.
            </p>
            <p>
              The detectors see solar wind speed, proton density, proton temperature and magnetic field strength. They never
              see Kp, though two setups use it to choose their quiet training hours. It also defines quiet time for scoring.
            </p>
          </Section>

          <Section id="anomaly">
            <p>
              <strong>The 3σ baseline</strong> learns the mean and spread of each reading during quiet conditions. An hour is an
              anomaly when any reading is more than three standard deviations away. It can say which reading set it off.
            </p>
            <p>
              <strong>Isolation Forest</strong> builds 300 random trees that split the data. Unusual hours take fewer splits to
              separate, so they score higher. It can catch odd combinations of normal-looking readings, but it gives one score
              and no reason.
            </p>
            <p>
              Each was fitted two ways, which makes four setups. The forest’s contamination setting stayed on automatic,
              because tuning it to the real storm rate would leak the answer.
            </p>
          </Section>

          <Section id="results">
            <p>Every setup raised at least one alert within 24 hours of every storm peak. Precision and false alarms tell them apart.</p>
        <div>
          <Table className="tabular-nums">
            <TableHeader>
              <TableRow><TableHead>Setup</TableHead><TableHead className="text-right">Precision</TableHead><TableHead className="text-right">Recall</TableHead><TableHead className="text-right">Quiet hours flagged</TableHead><TableHead className="text-right">Hours flagged</TableHead></TableRow>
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
            <p>Precision, recall within 24 hours of the peak, and quiet hours are averages across the five storms. The highest recall comes from flagging almost a third of all hours.</p>
          </Section>

          <Section id="fair">
            <p>
              <strong>Not at first.</strong> The baseline flagged fewer hours than the forest, which raises precision by itself.
              With both held to the same number of alerts, its average lead fell from 0.141 (p = 0.013) to 0.048 (p = 0.306).
              About two thirds of the lead came from the cutoff, not the detector.
            </p>
            <p>
              <strong>Storms it had not seen.</strong> I then built the quiet reference from the other four storms and scored the
              fifth. With equal alerts, precision was {fixed(held.precision)}, compared with {fixed(inSample.precision)} when the
              reference came from the same month. The baseline still led the forest, but not significantly.
            </p>
            <p>
              <strong>Other storm windows.</strong> A wider window changes both scores without changing either detector. The
              baseline’s precision lead closes at about 36 hours.
            </p>
        <div className="grid gap-6 rounded-xl bg-card p-4 text-foreground sm:grid-cols-2">
          <ul className="flex flex-wrap gap-5 text-sm text-muted-foreground sm:col-span-2">
            <li className="flex items-center gap-2"><i className="h-0.5 w-5 bg-spc" />3σ baseline, quiet hours</li>
            <li className="flex items-center gap-2"><i className="h-0.5 w-5 bg-forest" />Isolation Forest, all hours</li>
          </ul>
          <ToleranceChart title="Precision" data={tolerance("precision")} />
          <ToleranceChart title="Recall" data={tolerance("recall")} />
        </div>
          </Section>

          <Section id="failed">
            <p>
              Isolation Forest did worst in October 2003, when 54% of hours were disturbed. I expected busy months to explain its
              failures, because it treats rare as abnormal. Across all five months the data did not support that (Spearman
              r&nbsp;=&nbsp;−0.10, p&nbsp;=&nbsp;0.87). Five storms cannot rule it out either, so I don’t claim it.
            </p>
            <p>
              Missing data is another likely factor. In {unscored} of the {stormHours} storm hours that month, at least one
              instrument reported nothing. The forest cannot score an incomplete hour, while the baseline can use whatever
              readings remain.
            </p>
          </Section>

          <Section id="limits">
            <ul className="list-disc space-y-2 pl-5">
              <li><strong>Five storms is a small sample.</strong> It is too few to prove a modest difference between detectors.</li>
              <li><strong>The storm list is incomplete.</strong> It names one storm a month, so other real storms count as false alarms. Precision is a lower bound.</li>
              <li><strong>Some catalogued peak times look wrong.</strong> The Bastille Day and September 2017 times are 11 hours or more from the highest Kp, which moves the window the scores depend on.</li>
              <li><strong>Missing readings count against the forest.</strong> Any hour with a gap counts as &ldquo;not flagged&rdquo;, even during a storm.</li>
              <li><strong>Neighbouring hours are related.</strong> The {count(hours)} hours carry about as much information as 51 independent ones.</li>
              <li><strong>A key measurement is missing.</strong> The north-south direction of the magnetic field, Bz, controls how strongly a storm couples to Earth.</li>
              <li><strong>Warning time is not measured.</strong> The catalogue does not include storm onset times.</li>
            </ul>
            <p>This is a study of method, not a forecast. For real alerts, use <a className={link} href="https://www.swpc.noaa.gov/">NOAA SWPC</a>.</p>
          </Section>

          <Section id="built">
            <p>
              Python fits the detectors and writes the scores to a file. This site reads the file and rescores it in your
              browser. Tests compare the two across 210 combinations of storm, detector, cutoff and window.
            </p>
            <p>
              A separate daily check runs on live NOAA data with a simpler baseline, and its accuracy has not been measured. If
              the feed is stale or missing it says &ldquo;unknown&rdquo;, because a monitor that says all clear without data is
              worse than none.
            </p>
            <p>
              Read the <a className={link} href={`${REPO}/blob/main/RESULTS.md`}>full results</a>, the{" "}
              <a className={link} href={`${REPO}/blob/main/docs/METHODOLOGICAL_REVIEW.md`}>review of my methods</a> or the{" "}
              <a className={link} href={REPO}>source code</a>.
            </p>
          </Section>
        </div>
      </div>
    </article>
  );
}
