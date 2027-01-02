import type { Metadata } from "next";
import { Suspense } from "react";
import { AnomalyDetail, AnomalyLoading } from "@/components/anomaly-detail";

export const metadata: Metadata = {
  title: "One alert",
  description: "Readings, scores and outcome for a single alert.",
};

// One static page serves every anomaly. The set of anomalies depends on the
// threshold, so the address carries the settings plus the starting hour.
export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
      {/* Starts the data download with the page instead of after the scripts. */}
      <link rel="preload" as="fetch" crossOrigin="anonymous" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/storms.json`} />
      <Suspense fallback={<AnomalyLoading />}><AnomalyDetail /></Suspense>
    </div>
  );
}
