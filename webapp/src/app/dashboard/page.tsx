import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard/dashboard";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Explore solar wind anomalies across five storms, two detectors and any threshold.",
};

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <Suspense><Dashboard /></Suspense>
    </div>
  );
}
