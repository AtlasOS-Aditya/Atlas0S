import { Clock, CheckCircle2, XCircle, Ban, Loader2, ExternalLink, Server } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DeploymentRun } from "@/types/deployment-run";
import {
  STATUS_LABELS,
  STATUS_BG,
  isTerminalStatus,
} from "@/types/deployment-run";

interface Props {
  run: DeploymentRun;
  onCancel?: () => void;
  onRetry?: () => void;
  onDeployBackend?: () => void;
  cancelling?: boolean;
  retrying?: boolean;
  deployingBackend?: boolean;
}

function StatusIcon({ status }: { status: DeploymentRun["status"] }) {
  if (status === "completed") return <CheckCircle2 className="w-5 h-5 text-green-400" />;
  if (status === "failed") return <XCircle className="w-5 h-5 text-red-400" />;
  if (status === "cancelled") return <Ban className="w-5 h-5 text-slate-500" />;
  return <Loader2 className="w-5 h-5 text-primary animate-spin" />;
}

const STEPS: { key: string; label: string }[] = [
  { key: "preparing", label: "Preparing" },
  { key: "deploying_frontend", label: "Frontend" },
  { key: "deploying_backend", label: "Backend" },
  { key: "connecting_database", label: "Database" },
  { key: "completed", label: "Done" },
];

const STEP_ORDER = ["queued", "preparing", "deploying_frontend", "deploying_backend", "connecting_database", "completed"];

function stepIndex(status: string): number {
  return STEP_ORDER.indexOf(status);
}

export function DeploymentStatusCard({ run, onCancel, onRetry, onDeployBackend, cancelling, retrying, deployingBackend }: Props) {
  const terminal = isTerminalStatus(run.status);
  const currentIdx = stepIndex(run.status);

  const elapsed = run.completedAt
    ? Math.round((new Date(run.completedAt).getTime() - new Date(run.triggeredAt).getTime()) / 1000)
    : Math.round((Date.now() - new Date(run.triggeredAt).getTime()) / 1000);

  return (
    <Card className="border bg-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <StatusIcon status={run.status} />
            Deployment {run.id.slice(0, 8)}
          </CardTitle>
          <Badge className={`border text-xs font-mono ${STATUS_BG[run.status]}`}>
            {STATUS_LABELS[run.status]}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground font-mono mt-1">
          Project: {run.projectId.slice(0, 16)}…
          {run.planId && <span className="ml-2">Plan: {run.planId.slice(0, 8)}…</span>}
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Pipeline Progress */}
        {run.status !== "cancelled" && (
          <div>
            <p className="text-xs text-muted-foreground mb-2">Pipeline</p>
            <div className="flex items-center gap-1">
              {STEPS.map((step, idx) => {
                const stepIdx = idx === 4 ? STEP_ORDER.length - 1 : idx;
                const done = currentIdx > stepIdx || (currentIdx === stepIdx && terminal && run.status === "completed");
                const active = currentIdx === stepIdx && !terminal;
                const failed = run.status === "failed" && currentIdx === stepIdx;
                return (
                  <div key={step.key} className="flex items-center gap-1 flex-1">
                    <div className="flex-1">
                      <div
                        className={`h-1.5 rounded-full transition-all ${
                          failed
                            ? "bg-red-500"
                            : done
                            ? "bg-primary"
                            : active
                            ? "bg-primary/50 animate-pulse"
                            : "bg-muted"
                        }`}
                      />
                      <p className={`text-[10px] mt-1 text-center ${active ? "text-primary" : done ? "text-muted-foreground" : "text-muted-foreground/40"}`}>
                        {step.label}
                      </p>
                    </div>
                    {idx < STEPS.length - 1 && <div className="w-px h-3 bg-border" />}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Error */}
        {run.errorMessage && (
          <div className="bg-red-500/10 border border-red-500/20 rounded p-2 text-xs text-red-400 font-mono">
            {run.errorMessage}
          </div>
        )}

        {/* Live URLs */}
        {(run.frontendUrl || run.backendUrl || run.databaseUrl) && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Live URLs</p>
            {run.frontendUrl && (
              <a
                href={run.frontendUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-xs text-primary hover:underline font-mono"
              >
                <ExternalLink className="w-3 h-3" />
                Frontend — {run.frontendUrl}
              </a>
            )}
            {run.backendUrl && (
              <a
                href={run.backendUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-xs text-cyan-400 hover:underline font-mono"
              >
                <ExternalLink className="w-3 h-3" />
                Backend — {run.backendUrl}
              </a>
            )}
            {run.databaseUrl && (
              <p className="flex items-center gap-2 text-xs text-teal-400 font-mono break-all">
                <Clock className="w-3 h-3 shrink-0" />
                Database — {run.databaseUrl.slice(0, 60)}{run.databaseUrl.length > 60 ? "…" : ""}
              </p>
            )}
          </div>
        )}

        {/* Timing */}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Started {new Date(run.triggeredAt).toLocaleTimeString()}</span>
          <span>{terminal ? `${elapsed}s` : `${elapsed}s elapsed`}</span>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          {!terminal && onCancel && (
            <Button
              size="sm"
              variant="outline"
              onClick={onCancel}
              disabled={cancelling}
              className="text-xs"
            >
              {cancelling ? "Cancelling…" : "Cancel"}
            </Button>
          )}
          {(run.status === "failed" || run.status === "completed") && onRetry && (
            <Button
              size="sm"
              variant="outline"
              onClick={onRetry}
              disabled={retrying}
              className="text-xs border-primary/30 text-primary hover:bg-primary/10"
            >
              {retrying ? "Starting…" : "Retry Deployment"}
            </Button>
          )}
          {terminal && onDeployBackend && (
            <Button
              size="sm"
              variant="outline"
              onClick={onDeployBackend}
              disabled={deployingBackend}
              className="text-xs border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 gap-1.5"
              title="Run only the Render (backend) step — Vercel and Neon will be skipped"
            >
              <Server className="w-3 h-3" />
              {deployingBackend ? "Starting…" : "Deploy Backend"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
