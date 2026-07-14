import { Server, Database, Package, Globe, Clock, DollarSign, TrendingUp, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DeploymentSummary } from "@/types/deployment";

function Row({ icon: Icon, label, value, accent = false }: {
  icon:    React.ComponentType<{ className?: string }>;
  label:   string;
  value:   string | null;
  accent?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 py-2 border-b border-zinc-800 last:border-0">
      <Icon className="w-4 h-4 text-zinc-500 flex-shrink-0" />
      <span className="text-xs text-zinc-400 flex-1 min-w-0">{label}</span>
      <span className={cn(
        "text-xs font-medium text-right",
        accent ? "text-primary" : value ? "text-zinc-200" : "text-zinc-600"
      )}>
        {value ?? "Not detected"}
      </span>
    </div>
  );
}

function ConfidenceBar({ value }: { value: number }) {
  const color =
    value >= 80 ? "bg-green-500"  :
    value >= 60 ? "bg-yellow-500" :
    value >= 40 ? "bg-orange-500" : "bg-red-500";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-400">Deployment Confidence</span>
        <span className={cn("text-xs font-bold tabular-nums",
          value >= 80 ? "text-green-400" :
          value >= 60 ? "text-yellow-400" :
          value >= 40 ? "text-orange-400" : "text-red-400"
        )}>{value}%</span>
      </div>
      <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all duration-700", color)} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

interface DeploymentSummaryCardProps {
  summary: DeploymentSummary;
}

export function DeploymentSummaryCard({ summary }: DeploymentSummaryCardProps) {
  return (
    <div className="space-y-4">
      {/* Confidence */}
      <ConfidenceBar value={summary.deploymentConfidence} />

      {/* Detected stack */}
      <div>
        <h4 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">Detected Stack</h4>
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 divide-y divide-zinc-800">
          <Row icon={Globe}    label="Frontend"        value={summary.detectedFrontend} />
          <Row icon={Server}   label="Backend"         value={summary.detectedBackend} />
          <Row icon={Database} label="Database"        value={summary.detectedDatabase} />
          <Row icon={Zap}      label="ORM"             value={summary.detectedOrm} />
          <Row icon={Package}  label="Package Manager" value={summary.detectedPackageManager} />
        </div>
      </div>

      {/* Recommendations */}
      <div>
        <h4 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">Recommendations</h4>
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 divide-y divide-zinc-800">
          <Row icon={Server}      label="Hosting Provider"  value={summary.recommendedHosting}  accent />
          <Row icon={Database}    label="Database Provider" value={summary.recommendedDatabase} accent />
          <Row icon={DollarSign}  label="Estimated Cost"    value={summary.estimatedMonthlyCost} />
          <Row icon={Clock}       label="Deployment Time"   value={summary.estimatedDeploymentTime} />
        </div>
      </div>

      {/* Generated at */}
      <p className="text-[10px] text-zinc-600 text-right">
        Generated {new Date(summary.generatedAt).toLocaleString()}
      </p>
    </div>
  );
}
