import { useState, useMemo } from "react";
import { Rocket, Play, RefreshCw, AlertCircle, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useListProjects } from "@workspace/api-client-react";
import { DeploymentStatusCard } from "@/components/deployment-run/DeploymentStatusCard";
import { DeploymentLogsPanel } from "@/components/deployment-run/DeploymentLogsPanel";
import { DeploymentSummary } from "@/components/deployment-run/DeploymentSummary";
import {
  useDeploymentRuns,
  useDeploymentRun,
  useDeploymentLogs,
  useStartDeployment,
  useCancelDeployment,
  useRetryDeployment,
} from "@/hooks/use-deployment-runs";
import { isTerminalStatus } from "@/types/deployment-run";
import { useStructuredPlan } from "@/hooks/use-structured-plan";
import { useSmartQuestions } from "@/hooks/use-smart-questions";
import { generateDeploymentPayload } from "@/lib/deployment-payload-generator";

export default function DeploymentRunPage() {
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Projects list for the project picker
  const { data: projectsData } = useListProjects({ limit: 50, status: "all" });
  const projects = projectsData?.items ?? [];

  // All runs
  const { data: runs = [], isLoading: runsLoading } = useDeploymentRuns();

  // Active run (polls while running)
  const activeRun = runs.find((r) => r.id === activeRunId) ?? null;
  const isActive = activeRun ? !isTerminalStatus(activeRun.status) : false;

  const { data: liveRun } = useDeploymentRun(activeRunId, isActive);
  const displayRun = liveRun ?? activeRun;

  // Logs for active/selected run
  const { data: logs = [] } = useDeploymentLogs(activeRunId, isActive);

  // Fetch structured plan + questions for the selected project so the payload
  // can be computed and forwarded to the deployment pipeline. Both hooks are
  // disabled when no project is selected (enabled: !!projectId inside each).
  const { data: structuredPlan } = useStructuredPlan(selectedProjectId ?? "");
  const { data: smartQuestions = [] } = useSmartQuestions(selectedProjectId ?? "");

  // Compute deployment payload from plan + questions (no answers on this page —
  // the plan's detected values are still forwarded; UNKNOWN fields stay UNKNOWN).
  // This becomes the source-of-truth input for the orchestrator.
  const deploymentPayload = useMemo(
    () =>
      structuredPlan
        ? generateDeploymentPayload(structuredPlan, smartQuestions, {})
        : undefined,
    [structuredPlan, smartQuestions],
  );

  // Mutations
  const startMutation = useStartDeployment();
  const cancelMutation = useCancelDeployment();
  const retryMutation = useRetryDeployment();

  async function handleStart() {
    if (!selectedProjectId) {
      toast.error("Select a project first");
      return;
    }
    try {
      const run = await startMutation.mutateAsync({
        projectId: selectedProjectId,
        payload: deploymentPayload,
      });
      setActiveRunId(run.id);
      toast.success("Deployment started");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start deployment");
    }
  }

  async function handleCancel() {
    if (!activeRunId) return;
    try {
      await cancelMutation.mutateAsync(activeRunId);
      toast.info("Deployment cancelled");
    } catch {
      toast.error("Failed to cancel deployment");
    }
  }

  async function handleRetry(id: string) {
    try {
      const run = await retryMutation.mutateAsync(id);
      setActiveRunId(run.id);
      toast.success("Retry deployment started");
    } catch {
      toast.error("Failed to retry deployment");
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="border-b px-6 py-4 flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Rocket className="w-5 h-5 text-primary" />
            One-Click Deployment
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Deploy your project to Vercel, Render, and Neon in one step
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Project picker */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="text-xs gap-1">
                {selectedProjectId
                  ? (projects.find((p) => p.id === selectedProjectId)?.name ?? selectedProjectId.slice(0, 8))
                  : "Select Project"}
                <ChevronDown className="w-3 h-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {projects.length === 0 && (
                <DropdownMenuItem disabled className="text-xs text-muted-foreground">
                  No projects found
                </DropdownMenuItem>
              )}
              {projects.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  className="text-xs"
                  onClick={() => setSelectedProjectId(p.id)}
                >
                  {p.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            size="sm"
            onClick={handleStart}
            disabled={startMutation.isPending || !selectedProjectId}
            className="gap-2 text-xs"
          >
            {startMutation.isPending ? (
              <><RefreshCw className="w-3.5 h-3.5 animate-spin" />Starting…</>
            ) : (
              <><Play className="w-3.5 h-3.5" />Deploy Now</>
            )}
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex gap-0">
        {/* Left: Run History */}
        <div className="w-72 border-r flex flex-col shrink-0">
          <div className="px-4 py-3 border-b">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Run History ({runs.length})
            </p>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {runsLoading && (
              <p className="text-xs text-muted-foreground text-center py-8 font-mono">Loading…</p>
            )}
            {!runsLoading && runs.length === 0 && (
              <div className="text-center py-12 px-4">
                <Rocket className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">No deployments yet</p>
                <p className="text-[10px] text-muted-foreground/60 mt-1">
                  Select a project and click Deploy Now
                </p>
              </div>
            )}
            {runs.map((run) => (
              <button
                key={run.id}
                onClick={() => setActiveRunId(run.id)}
                className={`w-full text-left p-2 rounded-md text-xs transition-colors ${
                  activeRunId === run.id
                    ? "bg-primary/10 border border-primary/20"
                    : "hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center justify-between mb-0.5">
                  <span className="font-mono text-muted-foreground">{run.id.slice(0, 8)}</span>
                  <span
                    className={`text-[10px] font-mono ${
                      run.status === "completed"
                        ? "text-green-400"
                        : run.status === "failed"
                        ? "text-red-400"
                        : run.status === "cancelled"
                        ? "text-slate-500"
                        : "text-primary animate-pulse"
                    }`}
                  >
                    {run.status.replace(/_/g, " ")}
                  </span>
                </div>
                <p className="text-muted-foreground/60 text-[10px]">
                  {new Date(run.triggeredAt).toLocaleString()}
                </p>
                {run.frontendUrl && (
                  <p className="text-violet-400/70 text-[10px] truncate mt-0.5">{run.frontendUrl}</p>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Main content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {!displayRun ? (
            /* Empty state */
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="text-center max-w-sm">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                  <Rocket className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-base font-semibold mb-2">One-Click Deployment</h3>
                <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                  Add credentials in the Vault, connect a repository, then deploy your full stack to Vercel, Render, and Neon with a single click.
                </p>
                <div className="text-xs text-left space-y-2 bg-muted/30 rounded-lg p-4 font-mono">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-3 h-3 text-primary shrink-0" />
                    <span>Add Vercel, Render &amp; Neon credentials in Vault</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-3 h-3 text-primary shrink-0" />
                    <span>Connect a GitHub repository</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-3 h-3 text-primary shrink-0" />
                    <span>Generate a Deployment Plan (optional)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Play className="w-3 h-3 text-green-400 shrink-0" />
                    <span>Select your project and click Deploy Now</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 grid grid-cols-2 gap-0">
              {/* Left column: Status + Summary */}
              <div className="border-r p-4 overflow-y-auto space-y-4">
                <DeploymentStatusCard
                  run={displayRun}
                  onCancel={!isTerminalStatus(displayRun.status) ? handleCancel : undefined}
                  onRetry={isTerminalStatus(displayRun.status) ? () => handleRetry(displayRun.id) : undefined}
                  cancelling={cancelMutation.isPending}
                  retrying={retryMutation.isPending || startMutation.isPending}
                />
                {isTerminalStatus(displayRun.status) && (
                  <DeploymentSummary run={displayRun} />
                )}
              </div>

              {/* Right column: Logs */}
              <div className="p-4 min-h-0 flex flex-col">
                <div className="flex-1 min-h-0" style={{ height: "calc(100vh - 200px)" }}>
                  <DeploymentLogsPanel logs={logs} isLive={isActive} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
