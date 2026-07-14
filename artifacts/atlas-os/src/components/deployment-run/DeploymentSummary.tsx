import { ExternalLink, Globe, Server, Database, Clock, CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { DeploymentRun } from "@/types/deployment-run";
import { STATUS_BG, STATUS_LABELS } from "@/types/deployment-run";

interface Props {
  run: DeploymentRun;
}

function UrlRow({
  icon: Icon,
  label,
  url,
  color,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  url: string | null;
  color: string;
}) {
  if (!url) {
    return (
      <div className="flex items-center gap-3 py-2 border-b last:border-0">
        <Icon className={`w-4 h-4 ${color} opacity-30`} />
        <div>
          <p className="text-xs font-medium text-muted-foreground/50">{label}</p>
          <p className="text-xs text-muted-foreground/30 font-mono">Not deployed</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 py-2 border-b last:border-0">
      <Icon className={`w-4 h-4 ${color} shrink-0`} />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium">{label}</p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={`text-xs font-mono ${color} hover:underline flex items-center gap-1 truncate`}
        >
          {url}
          <ExternalLink className="w-3 h-3 shrink-0" />
        </a>
      </div>
      <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
    </div>
  );
}

export function DeploymentSummary({ run }: Props) {
  const duration = run.completedAt
    ? Math.round((new Date(run.completedAt).getTime() - new Date(run.triggeredAt).getTime()) / 1000)
    : null;

  const providersDeployed = [
    run.frontendProvider,
    run.backendProvider,
    run.databaseProvider,
  ].filter(Boolean);

  return (
    <Card className="border bg-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Deployment Summary</CardTitle>
          <Badge className={`border text-xs ${STATUS_BG[run.status]}`}>
            {run.status === "completed" ? (
              <><CheckCircle2 className="w-3 h-3 mr-1" />{STATUS_LABELS[run.status]}</>
            ) : run.status === "failed" ? (
              <><XCircle className="w-3 h-3 mr-1" />{STATUS_LABELS[run.status]}</>
            ) : (
              STATUS_LABELS[run.status]
            )}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Live URLs */}
        <div>
          <p className="text-xs text-muted-foreground mb-2">Deployment Targets</p>
          <div className="border rounded-md divide-y divide-border">
            <div className="p-2 space-y-0">
              <UrlRow icon={Globe} label={`Frontend${run.frontendProvider ? ` (${run.frontendProvider})` : ""}`} url={run.frontendUrl} color="text-violet-400" />
              <UrlRow icon={Server} label={`Backend${run.backendProvider ? ` (${run.backendProvider})` : ""}`} url={run.backendUrl} color="text-cyan-400" />
              <UrlRow icon={Database} label={`Database${run.databaseProvider ? ` (${run.databaseProvider})` : ""}`} url={run.databaseUrl} color="text-teal-400" />
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-muted/30 rounded p-2 text-center">
            <p className="text-lg font-mono font-semibold text-primary">{providersDeployed.length}</p>
            <p className="text-[10px] text-muted-foreground">Providers</p>
          </div>
          <div className="bg-muted/30 rounded p-2 text-center">
            <p className="text-lg font-mono font-semibold">
              {duration !== null ? `${duration}s` : "—"}
            </p>
            <p className="text-[10px] text-muted-foreground">Duration</p>
          </div>
          <div className="bg-muted/30 rounded p-2 text-center">
            <p className="text-lg font-mono font-semibold">
              {run.status === "completed" ? "✓" : run.status === "failed" ? "✗" : "…"}
            </p>
            <p className="text-[10px] text-muted-foreground">Result</p>
          </div>
        </div>

        {/* Timestamps */}
        <div className="text-xs text-muted-foreground space-y-1 font-mono">
          <div className="flex justify-between">
            <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Started</span>
            <span>{new Date(run.triggeredAt).toLocaleString()}</span>
          </div>
          {run.completedAt && (
            <div className="flex justify-between">
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Finished</span>
              <span>{new Date(run.completedAt).toLocaleString()}</span>
            </div>
          )}
        </div>

        {/* Plan reference */}
        {run.planId && (
          <p className="text-[10px] text-muted-foreground/50 font-mono">
            Plan: {run.planId}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
