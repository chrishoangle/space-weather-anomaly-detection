import type { Metadata } from "next";
import { Suspense } from "react";
import { AnomalyDetail } from "@/components/anomaly-detail";

export const metadata: Metadata = {
  title: "Anomaly detail",
  description: "Readings, scores and outcome for a single detected anomaly.",
};

// One static page serves every anomaly. The set of anomalies depends on the
// threshold, so the address carries the settings plus the starting hour.
export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
      <Suspense><AnomalyDetail /></Suspense>
    </div>
  );
}
