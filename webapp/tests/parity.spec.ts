import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  DETECTOR_KEYS, type DetectorKey, type StormRecord, cutoffFor, episodesFor, flaggedHours, flagsFor, metricsFor, scoreOf, truthMask,
} from "../src/lib/evaluation";

// Reference answers come from src/evaluation.py by way of
// scripts/export_parity_fixture.py.
const read = (path: string) => JSON.parse(readFileSync(join(__dirname, path), "utf8"));
const storms: StormRecord[] = read("../../docs/storms.json").storms;
const cases: {
  storm: string; detector: DetectorKey; sigma: number | null; tolerance: number;
  tp: number; fp: number; fn: number; tn: number; quiet: number; quietFlagged: number;
}[] = read("fixtures/parity.json");

test("browser scoring matches the Python evaluation in every reference case", () => {
  expect(cases).toHaveLength(210);
  for (const c of cases) {
    const rec = storms.find((s) => s.name === c.storm)!;
    const flags = flagsFor(rec, { detector: c.detector, mode: "default", sigma: c.sigma ?? 3, budget: 0, tolerance: c.tolerance });
    const { tp, fp, fn, tn, quiet, quietFlagged } = metricsFor(rec, flags, truthMask(rec, c.tolerance));
    expect({ tp, fp, fn, tn, quiet, quietFlagged }, `${c.storm} ${c.detector} ${c.sigma} ${c.tolerance}`).toEqual({
      tp: c.tp, fp: c.fp, fn: c.fn, tn: c.tn, quiet: c.quiet, quietFlagged: c.quietFlagged,
    });
  }
});

test("an alert budget flags exactly that many hours", () => {
  for (const rec of storms)
    for (const detector of DETECTOR_KEYS)
      for (const budget of [20, 120, 400]) {
        const flags = flagsFor(rec, { detector, mode: "budget", sigma: 3, budget, tolerance: 24 });
        expect(flags.filter(Boolean)).toHaveLength(budget);
      }
});

test("anomalies cover every flagged hour once and never touch", () => {
  for (const rec of storms)
    for (const detector of DETECTOR_KEYS) {
      const flags = flagsFor(rec, { detector, mode: "default", sigma: 3, budget: 0, tolerance: 24 });
      const episodes = episodesFor(rec, detector, flags, truthMask(rec, 24));
      expect(episodes.reduce((sum, e) => sum + e.hours, 0)).toBe(flags.filter(Boolean).length);
      episodes.forEach((e, i) => {
        expect(flags.slice(e.start, e.end + 1).every(Boolean)).toBe(true);
        if (i) expect(e.start).toBeGreaterThan(episodes[i - 1].end + 1);
      });
    }
});

test("the drawn cutoff separates flagged from unflagged hours", () => {
  for (const rec of storms)
    for (const detector of DETECTOR_KEYS)
      for (const mode of ["default", "budget"] as const) {
        const settings = { detector, mode, sigma: 3, budget: 120, tolerance: 24 };
        const flags = flagsFor(rec, settings);
        const cutoff = cutoffFor(rec, settings);
        scoreOf(rec, detector).forEach((score, i) => {
          if (score === null) return;
          if (flags[i]) expect(score).toBeGreaterThanOrEqual(cutoff);
          else expect(score).toBeLessThanOrEqual(cutoff);
        });
        const kinds = flaggedHours(rec, flags, truthMask(rec, 24));
        expect(kinds.storm + kinds.uncatalogued + kinds.unsettled + kinds.quiet).toBe(flags.filter(Boolean).length);
      }
});
