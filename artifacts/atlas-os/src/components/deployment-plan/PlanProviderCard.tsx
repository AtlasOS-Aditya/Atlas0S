import { useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, CheckCircle2, AlertCircle, ArrowLeftRight } from "lucide-react";
import type { ProviderRecommendation, ProviderRole } from "@/types/deployment-plan";
import { ROLE_LABELS, ROLE_COLORS, ROLE_BG } from "@/types/deployment-plan";

interface Props {
  recommendation: ProviderRecommendation;
}

function ScoreBar({ value, label }: { value: number; label: string }) {
  const color = value >= 90 ? "bg-green-400" : value >= 75 ? "bg-yellow-400" : "bg-orange-400";
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold">{value}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function PlanProviderCard({ recommendation: rec }: Props) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className={`border ${ROLE_BG[rec.role as ProviderRole] ?? "border-border/50"}`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <Badge
                variant="outline"
                className={`text-xs ${ROLE_COLORS[rec.role as ProviderRole] ?? ""}`}
              >
                {ROLE_LABELS[rec.role as ProviderRole] ?? rec.role}
              </Badge>
              <span className="text-xs text-muted-foreground">{rec.estimatedMonthlyCost}/mo</span>
            </div>
            <h3 className="text-base font-semibold">{rec.providerName}</h3>
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{rec.reason}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs text-muted-foreground">Confidence</p>
            <p className="text-lg font-bold font-mono">{rec.confidenceScore}%</p>
          </div>
        </div>

        {/* Score bars */}
        <div className="grid grid-cols-2 gap-3 mt-3">
          <ScoreBar value={rec.compatibilityScore} label="Compatibility" />
          <ScoreBar value={rec.confidenceScore} label="Confidence" />
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Cost + Time row */}
        <div className="grid grid-cols-3 gap-2">
          <MetricPill label="Monthly Cost" value={rec.estimatedMonthlyCost} />
          <MetricPill label="Build Time" value={rec.estimatedBuildTime} />
          <MetricPill label="Deploy Time" value={rec.estimatedDeploymentTime} />
        </div>

        {/* Expand toggle */}
        <Button
          variant="ghost"
          size="sm"
          className="w-full h-7 text-xs text-muted-foreground"
          onClick={() => setExpanded((p) => !p)}
        >
          {expanded ? (
            <><ChevronUp className="w-3.5 h-3.5 mr-1" /> Hide details</>
          ) : (
            <><ChevronDown className="w-3.5 h-3.5 mr-1" /> Show pros, cons & alternatives</>
          )}
        </Button>

        {expanded && (
          <div className="space-y-3 pt-1 border-t border-border/30">
            {/* Pros */}
            {rec.pros.length > 0 && (
              <div>
                <p className="text-xs font-medium text-green-400 mb-1.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Pros
                </p>
                <ul className="space-y-1">
                  {rec.pros.map((p, i) => (
                    <li key={i} className="text-xs text-muted-foreground flex gap-1.5">
                      <span className="text-green-400/60 shrink-0">+</span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Cons */}
            {rec.cons.length > 0 && (
              <div>
                <p className="text-xs font-medium text-red-400 mb-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> Cons
                </p>
                <ul className="space-y-1">
                  {rec.cons.map((c, i) => (
                    <li key={i} className="text-xs text-muted-foreground flex gap-1.5">
                      <span className="text-red-400/60 shrink-0">−</span>
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Trade-offs */}
            {rec.tradeOffs.length > 0 && (
              <div>
                <p className="text-xs font-medium text-yellow-400 mb-1.5 flex items-center gap-1">
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Trade-offs
                </p>
                <ul className="space-y-1">
                  {rec.tradeOffs.map((t, i) => (
                    <li key={i} className="text-xs text-muted-foreground flex gap-1.5">
                      <span className="text-yellow-400/60 shrink-0">⚖</span>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Alternatives */}
            {rec.alternatives.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1.5">Alternatives</p>
                <div className="space-y-1.5">
                  {rec.alternatives.map((alt, i) => (
                    <div key={i} className="rounded border border-border/30 bg-muted/10 px-2.5 py-2">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-xs font-medium">{alt.name}</span>
                        <span className="text-xs text-muted-foreground font-mono">{alt.estimatedMonthlyCost}/mo</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{alt.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MetricPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-border/30 bg-muted/20 p-2 text-center">
      <p className="text-xs text-muted-foreground leading-none mb-1">{label}</p>
      <p className="text-xs font-semibold font-mono">{value}</p>
    </div>
  );
}
