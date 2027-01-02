"use client";

import { type RefObject, useRef } from "react";
import { Database, Gauge, Radio, Sigma, Trees } from "lucide-react";
import { AnimatedBeam } from "@/components/ui/animated-beam";

function Node({
  ref, icon: Icon, title, children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  icon: typeof Database;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative z-10 flex flex-col items-center gap-3 text-center">
      <div ref={ref} className="grid size-14 place-items-center rounded-full border bg-card">
        <Icon className="size-6 text-primary" aria-hidden />
      </div>
      <div>
        <p className="font-medium">{title}</p>
        <p className="mx-auto mt-1 max-w-56 text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

export function Pipeline() {
  const box = useRef<HTMLDivElement>(null);
  const data = useRef<HTMLDivElement>(null);
  const spc = useRef<HTMLDivElement>(null);
  const forest = useRef<HTMLDivElement>(null);
  const score = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);
  const beam = { containerRef: box, pathColor: "var(--input)", pathOpacity: 0.6, duration: 4, repeatDelay: 1.5 };
  return (
    <div ref={box} className="relative grid gap-10 md:grid-cols-4 md:items-center">
      <Node ref={data} icon={Database} title="Telemetry">
        Hourly NASA OMNI2 data for five storm months, committed so results reproduce offline.
      </Node>
      <div className="grid gap-10">
        <Node ref={spc} icon={Sigma} title="3σ baseline">Flags readings far from a quiet reference period.</Node>
        <Node ref={forest} icon={Trees} title="Isolation Forest">Flags hours that are easy to isolate from the rest.</Node>
      </div>
      <Node ref={score} icon={Gauge} title="One evaluation path">
        Both detectors share an interface, so neither gets a metric the other does not.
      </Node>
      <Node ref={live} icon={Radio} title="Daily monitor">
        A scheduled job scores fresh NOAA data and reports &ldquo;unknown&rdquo; when the feed is stale.
      </Node>
      <div className="hidden md:block">
        <AnimatedBeam {...beam} fromRef={data} toRef={spc} gradientStartColor="var(--spc)" gradientStopColor="var(--spc)" />
        <AnimatedBeam {...beam} fromRef={data} toRef={forest} gradientStartColor="var(--spc)" gradientStopColor="var(--forest)" />
        <AnimatedBeam {...beam} delay={0.8} curvature={-90} fromRef={spc} toRef={score} gradientStartColor="var(--spc)" gradientStopColor="var(--spc)" />
        <AnimatedBeam {...beam} delay={0.8} curvature={90} fromRef={forest} toRef={score} gradientStartColor="var(--forest)" gradientStopColor="var(--spc)" />
        <AnimatedBeam {...beam} delay={1.6} fromRef={score} toRef={live} gradientStartColor="var(--spc)" gradientStopColor="var(--spc)" />
      </div>
    </div>
  );
}
