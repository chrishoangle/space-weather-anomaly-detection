// Browser-side scoring. Mirrors src/evaluation.py, and tests/parity.spec.ts
// checks it against that module. Where a comparison operator matters it
// matches the Python exactly: the hit window is closed at both ends, and a
// z-score must strictly exceed sigma to flag.

export const HOUR = 3600;
export const QUIET_KP = 3;
export const STORM_KP = 5;

export type DetectorKey = "spc_cal" | "spc_kp" | "if_all" | "if_quiet";
export type Feature = "speed" | "density" | "temperature" | "imf_magnitude";
type Series = (number | null)[];

export interface StormRecord {
  name: string;
  peak: number;
  maxKp: number;
  stormClass: string;
  t: number[];
  Kp: Series;
  features: Feature[];
  raw: Record<Feature, Series>;
  spc_kp: Record<Feature, Series>;
  spc_cal: Record<Feature, Series>;
  if_all: boolean[];
  if_all_score: Series;
  if_quiet: boolean[];
  if_quiet_score: Series;
}

export interface Settings {
  detector: DetectorKey;
  /** "default" uses each detector's own threshold, "budget" flags the top N hours. */
  mode: "default" | "budget";
  sigma: number;
  budget: number;
  tolerance: number;
}

export const DETECTORS: Record<
  DetectorKey,
  { label: string; short: string; family: "spc" | "forest"; published: string }
> = {
  spc_cal: {
    label: "3σ baseline, first half of month",
    short: "SPC, calendar",
    family: "spc",
    published: "SPC (3-sigma, calendar quiet half)",
  },
  spc_kp: {
    label: "3σ baseline, quiet hours",
    short: "SPC, Kp<3",
    family: "spc",
    published: "SPC (3-sigma, Kp<3 quiet rows)",
  },
  if_all: {
    label: "Isolation Forest, all hours",
    short: "Forest, all data",
    family: "forest",
    published: "Isolation Forest (fit on all data)",
  },
  if_quiet: {
    label: "Isolation Forest, quiet hours",
    short: "Forest, Kp<3",
    family: "forest",
    published: "Isolation Forest (fit on Kp<3 rows)",
  },
};
export const DETECTOR_KEYS = Object.keys(DETECTORS) as DetectorKey[];

const isSpc = (d: DetectorKey): d is "spc_cal" | "spc_kp" => DETECTORS[d].family === "spc";

/** One score per hour: the largest |z| for SPC, the anomaly score for the forest. */
export function scoreOf(rec: StormRecord, detector: DetectorKey): Series {
  if (!isSpc(detector)) {
    return detector === "if_all" ? rec.if_all_score : rec.if_quiet_score;
  }
  const z = rec[detector];
  return rec.t.map((_, i) => {
    let top: number | null = null;
    for (const f of rec.features) {
      const v = z[f]?.[i];
      if (v == null) continue;
      if (top === null || Math.abs(v) > top) top = Math.abs(v);
    }
    return top;
  });
}

function rankByScore(score: Series): number[] {
  return score
    .flatMap((v, i) => (v === null ? [] : [i]))
    .sort((a, b) => score[b]! - score[a]! || a - b);
}

/** Ranks rather than thresholds, so ties cannot push a budget over its size. */
export function flagsFor(rec: StormRecord, s: Settings): boolean[] {
  const score = scoreOf(rec, s.detector);
  if (s.mode === "budget") {
    const flags = new Array<boolean>(score.length).fill(false);
    for (const i of rankByScore(score).slice(0, s.budget)) flags[i] = true;
    return flags;
  }
  if (!isSpc(s.detector)) return s.detector === "if_all" ? rec.if_all : rec.if_quiet;
  return score.map((v) => v !== null && v > s.sigma);
}

/** The forest's "auto" contamination setting puts its cutoff here. */
const FOREST_CUTOFF = 0.5;

/** The score an hour had to reach to be flagged under these settings. */
export function cutoffFor(rec: StormRecord, s: Settings): number {
  if (s.mode === "default") return isSpc(s.detector) ? s.sigma : FOREST_CUTOFF;
  const score = scoreOf(rec, s.detector);
  return score[rankByScore(score).slice(0, s.budget).at(-1) ?? 0] ?? NaN;
}

export function truthMask(rec: StormRecord, tolerance: number): boolean[] {
  return rec.t.map((t) => Math.abs(t - rec.peak) <= tolerance * HOUR);
}

const ratio = (a: number, b: number) => (b ? a / b : NaN);

export interface Metrics {
  n: number;
  flagged: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number;
  recall: number;
  quiet: number;
  quietFlagged: number;
  quietRate: number;
}

export function metricsFor(rec: StormRecord, flags: boolean[], truth: boolean[]): Metrics {
  let tp = 0, fp = 0, fn = 0, tn = 0, quiet = 0, quietFlagged = 0;
  flags.forEach((flag, i) => {
    if (flag && truth[i]) tp++;
    else if (flag) fp++;
    else if (truth[i]) fn++;
    else tn++;
    const kp = rec.Kp[i];
    if (kp !== null && kp < QUIET_KP) {
      quiet++;
      if (flag) quietFlagged++;
    }
  });
  return {
    n: flags.length,
    flagged: tp + fp,
    tp, fp, fn, tn,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    quiet,
    quietFlagged,
    quietRate: ratio(quietFlagged, quiet),
  };
}

export interface CurvePoint {
  budget: number;
  recall: number;
  precision: number;
}

/** Sweeping the alert budget from 1 to N traces the precision-recall curve. */
export function prCurve(rec: StormRecord, detector: DetectorKey, truth: boolean[]): CurvePoint[] {
  const positives = truth.filter(Boolean).length;
  let tp = 0;
  return rankByScore(scoreOf(rec, detector)).map((i, k) => {
    if (truth[i]) tp++;
    return { budget: k + 1, recall: ratio(tp, positives), precision: tp / (k + 1) };
  });
}

export type Outcome = "storm" | "uncatalogued" | "unsettled" | "quiet";

export interface Episode {
  /** Row indices, inclusive at both ends. */
  start: number;
  end: number;
  hours: number;
  /** Row where the detector's score was highest. */
  peak: number;
  peakScore: number;
  maxKp: number | null;
  stormHours: number;
  outcome: Outcome;
  /** Feature with the largest |z| at the peak. Null for the forest, which gives no attribution. */
  driver: Feature | null;
}

function outcomeOf(inStorm: boolean, kp: number | null): Outcome {
  if (inStorm) return "storm";
  if ((kp ?? 0) >= STORM_KP) return "uncatalogued";
  return (kp ?? 0) >= QUIET_KP ? "unsettled" : "quiet";
}

/** What was happening during each flagged hour, counted hour by hour. */
export function flaggedHours(rec: StormRecord, flags: boolean[], truth: boolean[]): Record<Outcome, number> {
  const counts: Record<Outcome, number> = { storm: 0, uncatalogued: 0, unsettled: 0, quiet: 0 };
  flags.forEach((flag, i) => {
    if (flag) counts[outcomeOf(truth[i], rec.Kp[i])]++;
  });
  return counts;
}

/**
 * Group consecutive flagged hours into episodes.
 *
 * This is a display grouping only. Precision and recall stay hour-based,
 * because src/evaluation.py deliberately avoids inventing "false events". A
 * single unflagged hour ends an episode, so there is no merge-gap to tune.
 */
export function episodesFor(
  rec: StormRecord,
  detector: DetectorKey,
  flags: boolean[],
  truth: boolean[],
): Episode[] {
  const score = scoreOf(rec, detector);
  const episodes: Episode[] = [];
  for (let start = 0; start < flags.length; start++) {
    if (!flags[start]) continue;
    let end = start;
    while (flags[end + 1]) end++;

    let peak = start;
    let maxKp: number | null = null;
    let stormHours = 0;
    for (let i = start; i <= end; i++) {
      if ((score[i] ?? -Infinity) > (score[peak] ?? -Infinity)) peak = i;
      const kp = rec.Kp[i];
      if (kp !== null && (maxKp === null || kp > maxKp)) maxKp = kp;
      if (truth[i]) stormHours++;
    }

    let driver: Feature | null = null;
    if (isSpc(detector)) {
      for (const f of rec.features) {
        const z = Math.abs(rec[detector][f][peak] ?? 0);
        if (driver === null || z > Math.abs(rec[detector][driver][peak] ?? 0)) driver = f;
      }
    }

    episodes.push({
      start, end, hours: end - start + 1, peak,
      peakScore: score[peak] ?? NaN,
      maxKp, stormHours, driver,
      outcome: outcomeOf(stormHours > 0, maxKp),
    });
    start = end;
  }
  return episodes;
}

export const slugOf = (rec: Pick<StormRecord, "name">) =>
  rec.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
