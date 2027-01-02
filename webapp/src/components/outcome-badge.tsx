import { CircleCheck, CircleDashed, CircleX, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Outcome } from "@/lib/evaluation";
import { OUTCOMES } from "@/lib/format";
import { cn } from "@/lib/utils";

const LOOK = {
  storm: { icon: CircleCheck, tone: "text-good" },
  uncatalogued: { icon: Zap, tone: "text-warn" },
  unsettled: { icon: CircleDashed, tone: "text-muted-foreground" },
  quiet: { icon: CircleX, tone: "text-destructive" },
};

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const { icon: Icon, tone } = LOOK[outcome];
  return (
    <Badge variant="outline" className="h-6 gap-1.5 text-foreground">
      <Icon className={cn("size-3.5", tone)} aria-hidden />
      {OUTCOMES[outcome].label}
    </Badge>
  );
}
