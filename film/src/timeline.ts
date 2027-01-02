import { type DetectorKey, type StormRecord, flagsFor, truthMask } from "../../webapp/src/lib/evaluation";
import data from "../../docs/storms.json";

// Everything drawn comes from docs/storms.json, scored by the same code the
// website uses. Nothing in this folder invents or smooths a value.
export const storm = (data as unknown as { storms: StormRecord[] }).storms.find((s) => s.name === "St. Patrick's Day")!;
export const HOURS = storm.t.length;
export const field = storm.raw.imf_magnitude as number[];
if (field.some((v) => v === null)) throw new Error("the magnetic field has gaps, and the film would draw over them");

const truth = truthMask(storm, 24);
export const stormFrom = truth.indexOf(true);
export const stormTo = truth.lastIndexOf(true) + 1;

const track = (detector: DetectorKey) => {
  const flags = flagsFor(storm, { detector, mode: "default", sigma: 3, budget: 0, tolerance: 24 });
  const runs: [number, number][] = [];
  flags.forEach((on, i) => {
    if (!on) return;
    if (flags[i - 1]) runs.at(-1)![1] = i + 1;
    else runs.push([i, i + 1]);
  });
  /** Flagged hours that have fully passed by hour h: all of them, and those in the storm window. */
  const count = (h: number) => {
    const past = flags.slice(0, Math.floor(h));
    return { all: past.filter(Boolean).length, inStorm: past.filter((on, i) => on && truth[i]).length };
  };
  return { runs, count };
};
export const baseline = track("spc_cal");
export const forest = track("if_quiet");

// The film opens and closes on the finished month. The first frame, the last
// frame and the still image are therefore the same picture, so neither the
// start of playback nor the loop shows a jump.
export const SECONDS = 12;
const CLEAR = 1.4; // the finished month starts to fade
const START = 2; // the replay leaves 1 March
const END = 11; // the replay reaches 31 March

/** How long the replay lingers on each hour: about eight times longer around the storm. */
const linger = Array.from({ length: HOURS }, (_, h) => {
  const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
  const near = ease((h - (stormFrom - 50)) / 50) * (1 - ease((h - stormTo) / 60));
  const ends = 1.5 * (1 - ease(h / 40)) + 1.5 * ease((h - (HOURS - 40)) / 40);
  return 1 + 7 * near + ends;
});
const total = linger.reduce((a, b) => a + b, 0);

export function at(seconds: number): { hour: number; fade: number } {
  if (seconds < START) return { hour: HOURS, fade: Math.max(0, Math.min(1, (START - 0.1 - seconds) / (START - 0.1 - CLEAR))) };
  let left = Math.min(1, (seconds - START) / (END - START)) * total;
  for (let h = 0; h < HOURS; h++) {
    if (left <= linger[h]) return { hour: h + left / linger[h], fade: 1 };
    left -= linger[h];
  }
  return { hour: HOURS, fade: 1 };
}
