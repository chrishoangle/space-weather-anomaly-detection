import type { Feature, Outcome } from "./evaluation";

export const FEATURES: Record<Feature | "Kp", { label: string; unit: string }> = {
  speed: { label: "Solar wind speed", unit: "km/s" },
  density: { label: "Proton density", unit: "p/cm³" },
  temperature: { label: "Proton temperature", unit: "K" },
  imf_magnitude: { label: "Magnetic field", unit: "nT" },
  Kp: { label: "Kp index", unit: "" },
};

export const OUTCOMES: Record<Outcome, { label: string; explain: string }> = {
  storm: {
    label: "Catalogued storm",
    explain:
      "At least one flagged hour falls inside the hit window around the catalogued storm peak, so those hours count as true positives.",
  },
  uncatalogued: {
    label: "Uncatalogued storm",
    explain:
      "Kp reached 5 or more, which is officially a geomagnetic storm, but the catalogue lists only one storm per window. Every hour here is scored as a false positive, which is why the published precision is a lower bound.",
  },
  unsettled: {
    label: "Unsettled",
    explain:
      "Kp peaked between 3 and 5. The field was disturbed but below storm level, so these hours are scored as false positives.",
  },
  quiet: {
    label: "Quiet false alarm",
    explain:
      "Kp stayed below 3 throughout. By an independent measurement nothing was happening at Earth, so these hours count against the quiet-time false-alarm rate.",
  },
};

export const fixed = (v: number, digits = 3) => (Number.isFinite(v) ? v.toFixed(digits) : "n/a");
export const percent = (v: number, digits = 1) =>
  Number.isFinite(v) ? `${(v * 100).toFixed(digits)}%` : "n/a";
export const count = (v: number) => v.toLocaleString("en-US");

const utc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });
const DAY = utc({ day: "numeric", month: "short" });
const STAMP = utc({ day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const SHORT = utc({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const day = (t: number) => DAY.format(t * 1000);
export const stamp = (t: number) => STAMP.format(t * 1000);
export const shortStamp = (t: number) => SHORT.format(t * 1000);
/** Episode key used in URLs, for example 2003-10-29T06. */
export const hourKey = (t: number) => new Date(t * 1000).toISOString().slice(0, 13);

export function reading(value: number | null | undefined, unit: string): string {
  if (value == null) return "no data";
  const text = value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  return unit ? `${text} ${unit}` : text;
}
