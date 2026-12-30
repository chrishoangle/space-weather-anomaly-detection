"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { DETECTORS, DETECTOR_KEYS, type StormRecord, slugOf } from "@/lib/evaluation";
import { LIMITS, type View } from "@/lib/settings";

function Pick<T extends string>({
  label, value, items, onChange,
}: {
  label: string;
  value: T;
  items: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div>
      <span id={id} className="mb-1.5 block text-sm text-muted-foreground">{label}</span>
      <Select items={items} value={value} onValueChange={(v) => v && onChange(v as T)}>
        <SelectTrigger aria-labelledby={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value} className="min-h-10">{item.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Range({
  label, field, view, format, onChange, disabled,
}: {
  label: string;
  field: keyof typeof LIMITS;
  view: View;
  format: (v: number) => string;
  onChange: (patch: Partial<View>) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono">{format(view[field])}</span>
      </div>
      <Slider
        label={label}
        {...LIMITS[field]}
        value={[view[field]]}
        disabled={disabled}
        onValueChange={(v) => onChange({ [field]: Math.round((Array.isArray(v) ? v[0] : v) * 10) / 10 })}
      />
    </div>
  );
}

export function Controls({
  storms, view, onChange,
}: {
  storms: StormRecord[];
  view: View;
  onChange: (patch: Partial<View>) => void;
}) {
  const forest = DETECTORS[view.detector].family === "forest";
  return (
    <section
      aria-label="Settings"
      className="z-30 grid gap-x-5 gap-y-4 rounded-2xl border bg-card p-4 sm:grid-cols-2 lg:sticky lg:top-18 lg:grid-cols-[1.1fr_1.2fr_1.25fr_1fr_1fr] lg:shadow-xl lg:shadow-background"
    >
      <Pick
        label="Storm" value={view.storm} onChange={(storm) => onChange({ storm })}
        items={storms.map((s) => ({ value: slugOf(s), label: `${s.name}${/\d{4}/.test(s.name) ? "" : ` ${new Date(s.peak * 1000).getUTCFullYear()}`}` }))}
      />
      <Pick
        label="Detector" value={view.detector} onChange={(detector) => onChange({ detector })}
        items={DETECTOR_KEYS.map((key) => ({ value: key, label: DETECTORS[key].label }))}
      />
      <div>
        <span id="cutoff-mode" className="mb-1.5 block text-sm text-muted-foreground">Cutoff set by</span>
        <div role="group" aria-labelledby="cutoff-mode" className="grid h-10 grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(["default", "budget"] as const).map((mode) => (
            <Button
              key={mode} size="sm" className="h-full" variant={view.mode === mode ? "default" : "ghost"}
              aria-pressed={view.mode === mode} onClick={() => onChange({ mode })}
            >
              {mode === "default" ? "Threshold" : "Alert budget"}
            </Button>
          ))}
        </div>
      </div>
      {view.mode === "budget" ? (
        <Range label="Hours to flag" field="budget" view={view} format={String} onChange={onChange} />
      ) : forest ? (
        <div>
          <span className="mb-1.5 block text-sm text-muted-foreground">Threshold</span>
          <p className="text-sm leading-5">Fixed at 0.50. Use an alert budget to move it.</p>
        </div>
      ) : (
        <Range label="Threshold" field="sigma" view={view} format={(v) => `${v.toFixed(1)}σ`} onChange={onChange} />
      )}
      <Range label="Storm window" field="tolerance" view={view} format={(v) => `±${v} h`} onChange={onChange} />
    </section>
  );
}
