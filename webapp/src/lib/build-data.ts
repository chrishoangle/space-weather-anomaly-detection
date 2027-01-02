import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type DetectorKey, type StormRecord, flagsFor, metricsFor, scoreOf, truthMask,
} from "./evaluation";

/** Build-time only: read by server components while the static site is generated. */
export function readStorms(): StormRecord[] {
  return JSON.parse(readFileSync(join(process.cwd(), "public/storms.json"), "utf8")).storms;
}

const base = { sigma: 3, budget: 0, tolerance: 24 };

/**
 * The RESULTS.md section 4.6 re-test: give the baseline the forest's alert budget.
 *
 * A sigma threshold cannot split hours with equal scores, so ties at the cut
 * are all kept. That is why March 2015 flags 130 hours against the forest's 129.
 */
export function matchedBudget(storms: StormRecord[]) {
  return storms.map((rec) => {
    const truth = truthMask(rec, 24);
    const at = (detector: DetectorKey) => metricsFor(rec, defaultFlags(rec, detector), truth);
    const forest = at("if_all");
    const score = scoreOf(rec, "spc_cal");
    const cut = score.filter((v) => v !== null).sort((a, b) => b - a)[forest.flagged - 1];
    const matched = metricsFor(rec, score.map((v) => v !== null && v >= cut), truth);
    return {
      name: rec.name,
      forest: forest.precision,
      baseline: at("spc_cal").precision,
      matched: matched.precision,
    };
  });
}

export function defaultFlags(rec: StormRecord, detector: DetectorKey) {
  return flagsFor(rec, { ...base, detector, mode: "default" });
}
