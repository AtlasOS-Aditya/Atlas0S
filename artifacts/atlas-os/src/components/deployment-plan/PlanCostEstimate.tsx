import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DollarSign, TrendingUp, CheckCircle2 } from "lucide-react";
import type { CostEstimate } from "@/types/deployment-plan";

interface Props {
  costEstimate: CostEstimate;
}

export function PlanCostEstimate({ costEstimate: ce }: Props) {
  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-foreground/80 uppercase tracking-wider">
            Cost Estimate
          </CardTitle>
          {ce.freeTierEligible && (
            <Badge variant="outline" className="text-xs text-green-400 border-green-400/30">
              Free Tier Available
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Total cost */}
        <div className="rounded-lg border border-border/40 bg-muted/20 p-4">
          <div className="flex items-center gap-2 mb-1">
            <DollarSign className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">Estimated Monthly Cost</span>
          </div>
          <p className="text-2xl font-bold font-mono">
            {ce.totalMonthlyMin}
            <span className="text-muted-foreground text-lg"> – </span>
            {ce.totalMonthlyMax}
          </p>
          {ce.freeTierEligible && (
            <p className="text-xs text-green-400/80 mt-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {ce.freeTierDescription}
            </p>
          )}
        </div>

        {/* Breakdown table */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">Breakdown by Service</p>
          <div className="space-y-1.5">
            {ce.breakdown.map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded border border-border/30 bg-muted/10 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium">{item.service}</span>
                    <span className="text-xs text-muted-foreground">({item.provider})</span>
                  </div>
                  {item.freeTier && item.freeTierLimit && (
                    <p className="text-xs text-green-400/70 mt-0.5 truncate">{item.freeTierLimit}</p>
                  )}
                </div>
                <div className="text-right shrink-0 ml-2">
                  <span className="text-xs font-mono font-semibold">
                    {item.monthlyMin === item.monthlyMax
                      ? item.monthlyMax
                      : `${item.monthlyMin}–${item.monthlyMax}`}
                  </span>
                  {item.freeTier && (
                    <Badge variant="outline" className="text-xs text-green-400 border-green-400/30 ml-1.5">
                      free tier
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Scaling limits */}
        {ce.scalingLimits.length > 0 && (
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" /> Scaling Limits & Notes
            </p>
            <ul className="space-y-1.5">
              {ce.scalingLimits.map((limit, i) => (
                <li key={i} className="text-xs text-muted-foreground flex gap-2">
                  <span className="text-muted-foreground/40 shrink-0">•</span>
                  {limit}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
