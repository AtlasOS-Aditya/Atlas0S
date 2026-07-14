import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import type { WorkflowRun, WorkflowStatus } from "@/types/workflow";

const STATUS_STYLES: Record<WorkflowStatus, string> = {
  draft:     "bg-zinc-800 text-zinc-400 border-zinc-700",
  pending:   "bg-zinc-700 text-zinc-300 border-zinc-600",
  running:   "bg-orange-500/20 text-orange-400 border-orange-500/40",
  waiting:   "bg-blue-500/20 text-blue-400 border-blue-500/40",
  paused:    "bg-amber-500/20 text-amber-400 border-amber-500/40",
  retrying:  "bg-amber-500/20 text-amber-400 border-amber-500/40",
  completed: "bg-emerald-500/20 text-emerald-400 border-emerald-500/40",
  failed:    "bg-red-500/20 text-red-400 border-red-500/40",
  cancelled: "bg-zinc-800 text-zinc-500 border-zinc-700",
};

const STATUS_DOT: Record<WorkflowStatus, string> = {
  draft:     "bg-zinc-500",
  pending:   "bg-zinc-400",
  running:   "bg-orange-400 animate-pulse",
  waiting:   "bg-blue-400 animate-pulse",
  paused:    "bg-amber-400",
  retrying:  "bg-amber-400 animate-pulse",
  completed: "bg-emerald-400",
  failed:    "bg-red-400",
  cancelled: "bg-zinc-500",
};

function formatDuration(startedAt?: string, completedAt?: string): string {
  if (!startedAt) return "—";
  const start = new Date(startedAt).getTime();
  const end = completedAt ? new Date(completedAt).getTime() : Date.now();
  const ms = end - start;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;
}

function formatDate(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

interface WorkflowRunCardProps {
  run: WorkflowRun;
  onClick?: () => void;
  selected?: boolean;
}

export function WorkflowRunCard({ run, onClick, selected }: WorkflowRunCardProps) {
  const progress =
    run.totalSteps > 0
      ? Math.round((run.currentStepIndex / run.totalSteps) * 100)
      : run.status === "completed"
      ? 100
      : 0;

  return (
    <Card
      className={`cursor-pointer transition-colors border ${
        selected
          ? "border-[#E8700A]/60 bg-[#E8700A]/5"
          : "border-zinc-800 hover:border-zinc-700 bg-zinc-900"
      }`}
      onClick={onClick}
    >
      <CardContent className="p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${STATUS_DOT[run.status]}`} />
            <span className="font-mono text-xs text-zinc-500 truncate">
              {run.id.slice(0, 8)}
            </span>
          </div>
          <Badge
            variant="outline"
            className={`text-xs capitalize flex-shrink-0 ${STATUS_STYLES[run.status]}`}
          >
            {run.status}
          </Badge>
        </div>

        {/* Definition name */}
        <div className="text-sm font-medium text-zinc-200 leading-tight">
          {run.definition?.name ?? run.definitionId.replace("tpl-", "").replace(/-/g, " ")}
        </div>

        {/* Progress */}
        {run.totalSteps > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-zinc-500">
              <span>Step {run.currentStepIndex} / {run.totalSteps}</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} className="h-1" />
          </div>
        )}

        {/* Error */}
        {run.error && (
          <p className="text-xs text-red-400 font-mono truncate">{run.error}</p>
        )}

        {/* Footer */}
        <div className="flex justify-between text-xs text-zinc-600">
          <span>{formatDate(run.createdAt)}</span>
          <span>{formatDuration(run.startedAt, run.completedAt)}</span>
        </div>
      </CardContent>
    </Card>
  );
}
