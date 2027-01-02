"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

export interface TolerancePoint { hours: number; spc: number; forest: number }

export function ToleranceChart({ data, title }: { data: TolerancePoint[]; title: string }) {
  return (
    <figure>
      <figcaption className="mb-2 font-medium">{title}</figcaption>
      <ChartContainer
        config={{ spc: { label: "3σ baseline", color: "var(--spc)" }, forest: { label: "Isolation Forest", color: "var(--forest)" } }}
        className="aspect-auto h-56 w-full"
        aria-label={`${title} by storm window size, for both detectors`}
      >
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis tick={{ fill: "var(--muted-foreground)" }} dataKey="hours" tickFormatter={(v) => `±${v} h`} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: "var(--muted-foreground)" }} domain={[0, 1]} tickCount={5} width={36} tickLine={false} axisLine={false} />
          <ChartTooltip isAnimationActive={false} content={<ChartTooltipContent indicator="line" labelFormatter={(_, p) => `±${p[0]?.payload.hours} hours`} />} />
          <Line dataKey="spc" stroke="var(--spc)" strokeWidth={2} dot={{ r: 3, fill: "var(--spc)" }} isAnimationActive={false} />
          <Line dataKey="forest" stroke="var(--forest)" strokeWidth={2} dot={{ r: 3, fill: "var(--forest)" }} isAnimationActive={false} />
        </LineChart>
      </ChartContainer>
    </figure>
  );
}
