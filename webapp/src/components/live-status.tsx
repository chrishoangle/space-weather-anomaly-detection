"use client";

import { useEffect, useState } from "react";
import { CircleCheck, CircleHelp, TriangleAlert } from "lucide-react";
import { STATUS_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

interface Status {
  schema: number;
  status: string;
  generated_at: string;
  message?: string;
  data_age_hours: number;
  n_samples: number;
  n_flagged: number;
  storm_class?: string;
  active_now?: boolean;
}

// The job publishes at least every three days. Past four, something is broken
// and the page says "unknown" rather than repeat an old verdict.
const STALE_HOURS = 4 * 24;

type Tone = "ok" | "alert" | "unknown";
interface View { tone: Tone; head: string; detail: string }

const ago = (h: number) =>
  h < 1 ? `${Math.round(h * 60)} minutes ago` : h < 48 ? `${Math.round(h)} hours ago` : `${Math.round(h / 24)} days ago`;

export function describe(s: Status, now: number): View {
  if (s?.schema !== 1) {
    return { tone: "unknown", head: "Live monitor: unknown", detail: "The published status is in a format this page does not recognise." };
  }
  const published = Date.parse(s.generated_at);
  const age = Number.isNaN(published) ? Infinity : (now - published) / 3.6e6;
  if (!(age <= STALE_HOURS)) {
    return {
      tone: "unknown",
      head: "Live monitor: unknown",
      detail: Number.isFinite(age)
        ? `The scheduled job last published ${ago(age)}. That is too old to trust, so this page will not repeat its verdict.`
        : "The published status carries no usable timestamp.",
    };
  }
  if (s.status !== "ok") {
    return { tone: "unknown", head: "Live monitor: unknown", detail: `The job ran ${ago(age)} but NOAA data was unusable. ${s.message ?? ""}` };
  }
  return {
    tone: s.active_now ? "alert" : "ok",
    head: s.active_now ? "Live monitor: anomaly in the latest sample" : "Live monitor: nothing anomalous",
    detail: `Conditions ${s.storm_class ?? "unclassified"}. ${s.n_flagged} of ${s.n_samples} samples flagged when the job ran ${ago(age)}.`,
  };
}

const ICON = { ok: CircleCheck, alert: TriangleAlert, unknown: CircleHelp };
const TONE = { ok: "text-good", alert: "text-warn", unknown: "text-muted-foreground" };

export function LiveStatus({ className }: { className?: string }) {
  const [view, setView] = useState<View>({
    tone: "unknown",
    head: "Checking the live monitor",
    detail: "Reading the status the scheduled job last published.",
  });

  useEffect(() => {
    // Read from the main branch first: the daily job commits there with
    // [skip ci], so the copy bundled at build time is usually older.
    const read = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    read(STATUS_URL)
      .catch(() => read(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/status.json`))
      .then((s) => setView(describe(s, Date.now())))
      .catch(() =>
        setView({ tone: "unknown", head: "Live monitor: unknown", detail: "No status could be loaded, so there is nothing to report." }),
      );
  }, []);

  const Icon = ICON[view.tone];
  return (
    <div role="status" data-testid="live-status" className={cn("flex gap-3 rounded-xl border bg-card p-4 text-sm", className)}>
      <Icon className={cn("mt-0.5 size-5 shrink-0", TONE[view.tone])} aria-hidden />
      <div>
        <p className="font-medium">{view.head}</p>
        <p className="mt-1 text-muted-foreground">{view.detail}</p>
      </div>
    </div>
  );
}
