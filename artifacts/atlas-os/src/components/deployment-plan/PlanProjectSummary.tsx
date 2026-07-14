import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProjectSummary } from "@/types/deployment-plan";
import { CheckCircle2, AlertTriangle, XCircle, Code2, Database, Package, Globe } from "lucide-react";

interface Props {
  summary: ProjectSummary;
}

const statusConfig = {
  ready: { icon: CheckCircle2, color: "text-green-400", label: "Deployment Ready", bg: "bg-green-400/10 border-green-400/20" },
  almost: { icon: AlertTriangle, color: "text-yellow-400", label: "Almost Ready", bg: "bg-yellow-400/10 border-yellow-400/20" },
  "not-ready": { icon: XCircle, color: "text-red-400", label: "Not Ready", bg: "bg-red-400/10 border-red-400/20" },
};

export function PlanProjectSummary({ summary }: Props) {
  const status = statusConfig[summary.readinessStatus];
  const StatusIcon = status.icon;

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-foreground/80 uppercase tracking-wider">
            Project Summary
          </CardTitle>
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium ${status.bg} ${status.color}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            {status.label}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Stack Grid */}
        <div className="grid grid-cols-2 gap-3">
          <StackItem icon={Code2} label="Frontend" value={summary.frontend} />
          <StackItem icon={Globe} label="Backend" value={summary.backend} />
          <StackItem icon={Database} label="Database" value={summary.database} />
          <StackItem icon={Package} label="Package Manager" value={summary.packageManager} />
        </div>

        {/* ORM */}
        {summary.orm && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">ORM:</span>
            <Badge variant="outline" className="text-xs font-mono">{summary.orm}</Badge>
          </div>
        )}

        {/* Frameworks */}
        {summary.detectedFrameworks.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-2">Detected Frameworks</p>
            <div className="flex flex-wrap gap-1.5">
              {summary.detectedFrameworks.map((fw) => (
                <Badge key={fw} variant="secondary" className="text-xs">{fw}</Badge>
              ))}
            </div>
          </div>
        )}

        {/* Env Vars */}
        {summary.envVarsDetected.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-2">Detected Environment Variables</p>
            <div className="flex flex-wrap gap-1.5">
              {summary.envVarsDetected.slice(0, 8).map((v) => (
                <Badge key={v} variant="outline" className="text-xs font-mono text-yellow-400/80">{v}</Badge>
              ))}
              {summary.envVarsDetected.length > 8 && (
                <Badge variant="outline" className="text-xs text-muted-foreground">
                  +{summary.envVarsDetected.length - 8} more
                </Badge>
              )}
            </div>
          </div>
        )}

        {/* Missing Secrets */}
        {summary.missingSecrets.length > 0 && (
          <div className="rounded-md border border-red-400/20 bg-red-400/5 p-3">
            <p className="text-xs font-medium text-red-400 mb-1.5 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              Security Issues Detected
            </p>
            <ul className="space-y-0.5">
              {summary.missingSecrets.map((s, i) => (
                <li key={i} className="text-xs text-red-300/80">{s}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Readiness Score */}
        <div className="flex items-center justify-between pt-1 border-t border-border/30">
          <span className="text-xs text-muted-foreground">Readiness Score</span>
          <div className="flex items-center gap-2">
            <div className="w-24 h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  summary.readinessScore >= 100
                    ? "bg-green-400"
                    : summary.readinessScore >= 60
                    ? "bg-yellow-400"
                    : "bg-red-400"
                }`}
                style={{ width: `${summary.readinessScore}%` }}
              />
            </div>
            <span className="text-xs font-mono font-semibold">{summary.readinessScore}%</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StackItem({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="flex items-start gap-2.5 p-2.5 rounded-md border border-border/30 bg-muted/20">
      <Icon className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground leading-none mb-1">{label}</p>
        <p className="text-xs font-medium truncate">{value ?? "Not detected"}</p>
      </div>
    </div>
  );
}
