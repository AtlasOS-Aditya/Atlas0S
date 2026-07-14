import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { RiskItem, RiskSeverity } from "@/types/deployment-plan";
import { SEVERITY_COLORS, SEVERITY_BG } from "@/types/deployment-plan";
import { cn } from "@/lib/utils";

interface Props {
  risks: RiskItem[];
}

const SEVERITY_ORDER: RiskSeverity[] = ["critical", "high", "medium", "low"];
const SEVERITY_LABELS: Record<RiskSeverity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};
const SEVERITY_EMOJI: Record<RiskSeverity, string> = {
  critical: "🔴",
  high: "🟠",
  medium: "🟡",
  low: "🟢",
};

const CATEGORY_LABELS: Record<string, string> = {
  deployment: "Deployment",
  configuration: "Configuration",
  security: "Security",
  dependency: "Dependency",
  service: "Service",
};

export function PlanRiskAnalysis({ risks }: Props) {
  const criticalCount = risks.filter((r) => r.severity === "critical").length;
  const highCount = risks.filter((r) => r.severity === "high").length;

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-foreground/80 uppercase tracking-wider flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            Risk Analysis
          </CardTitle>
          <div className="flex items-center gap-1.5">
            {criticalCount > 0 && (
              <Badge variant="outline" className="text-xs text-red-400 border-red-400/30">
                {criticalCount} critical
              </Badge>
            )}
            {highCount > 0 && (
              <Badge variant="outline" className="text-xs text-orange-400 border-orange-400/30">
                {highCount} high
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {risks.length === 0 && (
          <div className="flex flex-col items-center py-8 text-center">
            <ShieldCheck className="w-8 h-8 text-green-400 mb-2" />
            <p className="text-sm font-medium text-green-400">No risks detected</p>
            <p className="text-xs text-muted-foreground mt-1">Your deployment looks good to go.</p>
          </div>
        )}

        {SEVERITY_ORDER.map((severity) => {
          const group = risks.filter((r) => r.severity === severity);
          if (group.length === 0) return null;

          return (
            <div key={severity}>
              <p className={cn("text-xs font-medium mb-2 flex items-center gap-1.5", SEVERITY_COLORS[severity])}>
                <span>{SEVERITY_EMOJI[severity]}</span>
                {SEVERITY_LABELS[severity]} ({group.length})
              </p>
              <div className="space-y-2">
                {group.map((risk, i) => (
                  <RiskCard key={i} risk={risk} />
                ))}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function RiskCard({ risk }: { risk: RiskItem }) {
  return (
    <div className={cn("rounded-lg border p-3 space-y-2", SEVERITY_BG[risk.severity])}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-xs font-semibold">{risk.title}</span>
            <Badge variant="outline" className="text-xs py-0 text-muted-foreground">
              {CATEGORY_LABELS[risk.category] ?? risk.category}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{risk.description}</p>
        </div>
      </div>
      <div className="rounded border border-border/20 bg-background/30 px-2.5 py-2">
        <p className="text-xs font-medium text-foreground/70 mb-0.5">Mitigation</p>
        <p className="text-xs text-muted-foreground leading-relaxed">{risk.mitigation}</p>
      </div>
    </div>
  );
}
