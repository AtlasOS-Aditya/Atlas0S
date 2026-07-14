import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckSquare, Square, Clock, AlertCircle } from "lucide-react";
import type { DeploymentStep } from "@/types/deployment-plan";
import { STEP_CATEGORY_COLORS } from "@/types/deployment-plan";
import { cn } from "@/lib/utils";

interface Props {
  steps: DeploymentStep[];
}

export function PlanChecklist({ steps }: Props) {
  const [completed, setCompleted] = useState<Set<number>>(new Set());

  const toggle = (order: number) => {
    setCompleted((prev) => {
      const next = new Set(prev);
      if (next.has(order)) next.delete(order);
      else next.add(order);
      return next;
    });
  };

  const doneCount = completed.size;
  const totalRequired = steps.filter((s) => s.required).length;

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-foreground/80 uppercase tracking-wider">
            Deployment Checklist
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${steps.length > 0 ? (doneCount / steps.length) * 100 : 0}%` }}
              />
            </div>
            <span className="text-xs font-mono text-muted-foreground">
              {doneCount}/{steps.length}
            </span>
          </div>
        </div>
        {totalRequired > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            {totalRequired} required steps · {steps.length - totalRequired} optional
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {steps.map((step) => {
          const done = completed.has(step.order);
          const categoryColor = STEP_CATEGORY_COLORS[step.category] ?? "text-muted-foreground";

          return (
            <button
              key={step.order}
              onClick={() => toggle(step.order)}
              className={cn(
                "w-full text-left rounded-lg border p-3 transition-all",
                done
                  ? "border-primary/20 bg-primary/5 opacity-70"
                  : "border-border/40 bg-muted/10 hover:border-border hover:bg-muted/20"
              )}
            >
              <div className="flex items-start gap-3">
                {/* Checkbox */}
                <div className="shrink-0 mt-0.5">
                  {done ? (
                    <CheckSquare className="w-4 h-4 text-primary" />
                  ) : (
                    <Square className="w-4 h-4 text-muted-foreground" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-xs font-mono text-muted-foreground shrink-0">
                      #{step.order}
                    </span>
                    <span className={cn("text-xs font-medium", done && "line-through text-muted-foreground")}>
                      {step.title}
                    </span>
                    <div className="flex items-center gap-1.5 ml-auto">
                      {!step.required && (
                        <Badge variant="outline" className="text-xs text-muted-foreground py-0">
                          optional
                        </Badge>
                      )}
                      <Badge variant="outline" className={cn("text-xs py-0", categoryColor)}>
                        {step.category}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{step.description}</p>
                  <div className="flex items-center gap-1 mt-1.5">
                    <Clock className="w-3 h-3 text-muted-foreground/60" />
                    <span className="text-xs text-muted-foreground/60">{step.estimatedTime}</span>
                    {step.dependsOn.length > 0 && (
                      <>
                        <span className="text-muted-foreground/40 mx-1">·</span>
                        <AlertCircle className="w-3 h-3 text-muted-foreground/40" />
                        <span className="text-xs text-muted-foreground/40">
                          depends on step{step.dependsOn.length > 1 ? "s" : ""} {step.dependsOn.join(", ")}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </CardContent>
    </Card>
  );
}
