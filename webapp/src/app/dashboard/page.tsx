import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard, DashboardLoading, Glossary } from "@/components/dashboard/dashboard";

export const metadata: Metadata = {
  title: "Replay",
  description: "Play five solar storm months hour by hour and see when each detector raises an alert.",
};

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      {/* Starts the data download with the page instead of after the scripts. */}
      <link rel="preload" as="fetch" crossOrigin="anonymous" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/storms.json`} />
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-medium tracking-tight font-stretch-[115%]">Replay a solar storm</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Play the month hour by hour and see when a detector raises an alert</p>
        </div>
        <Glossary />
      </div>
      <Suspense fallback={<DashboardLoading />}><Dashboard /></Suspense>
    </div>
  );
}
