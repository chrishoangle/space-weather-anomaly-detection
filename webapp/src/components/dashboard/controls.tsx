"use client";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { DETECTORS } from "@/lib/evaluation";
import { LIMITS, type View } from "@/lib/settings";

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
  view, onChange,
}: {
  view: View;
  onChange: (patch: Partial<View>) => void;
}) {
  const forest = DETECTORS[view.detector].family === "forest";
  return (
    <section aria-label="Settings" className="space-y-4">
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
          <p className="text-sm text-muted-foreground">The forest sets its own threshold, 0.50. Use an alert budget to move it.</p>
        </div>
      ) : (
        <Range label="Threshold" field="sigma" view={view} format={(v) => `${v.toFixed(1)}σ`} onChange={onChange} />
      )}
      <Range label="Storm window" field="tolerance" view={view} format={(v) => `±${v} h`} onChange={onChange} />
    </section>
  );
}
