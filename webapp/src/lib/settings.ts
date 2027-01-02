import { DETECTOR_KEYS, type DetectorKey, type Settings } from "./evaluation";

// Dashboard state lives in the URL, so an anomaly link carries the exact
// threshold that produced it and Back restores the view.
export interface View extends Settings {
  storm: string;
  /** Hour of the month the replay is on. Below zero means the catalogued storm peak. */
  hour: number;
}

export const DEFAULT_VIEW: View = {
  // The pair the home page headline is about.
  storm: "st-patrick-s-day",
  detector: "if_quiet",
  mode: "default",
  sigma: 3,
  budget: 120,
  tolerance: 24,
  hour: -1,
};

export const LIMITS = {
  sigma: { min: 1.5, max: 6, step: 0.1 },
  budget: { min: 20, max: 400, step: 10 },
  tolerance: { min: 6, max: 48, step: 6 },
} as const;

export function parseView(params: URLSearchParams): View {
  const num = (key: keyof typeof LIMITS) => {
    const raw = params.get(key);
    const value = raw === null ? NaN : Number(raw);
    if (!Number.isFinite(value)) return DEFAULT_VIEW[key];
    return Math.min(LIMITS[key].max, Math.max(LIMITS[key].min, value));
  };
  const detector = params.get("detector") as DetectorKey;
  return {
    storm: params.get("storm") ?? DEFAULT_VIEW.storm,
    detector: DETECTOR_KEYS.includes(detector) ? detector : DEFAULT_VIEW.detector,
    mode: params.get("mode") === "budget" ? "budget" : "default",
    sigma: num("sigma"),
    budget: Math.round(num("budget")),
    tolerance: num("tolerance"),
    hour: /^\d{1,3}$/.test(params.get("hour") ?? "") ? Number(params.get("hour")) : DEFAULT_VIEW.hour,
  };
}

export function viewQuery(view: View, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(DEFAULT_VIEW) as (keyof View)[]) {
    if (view[key] !== DEFAULT_VIEW[key]) params.set(key, String(view[key]));
  }
  for (const [key, value] of Object.entries(extra)) params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : "";
}
