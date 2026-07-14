import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useWorkflowRuns,
  useWorkflowDefinitions,
  useWorkflowRun,
  useWorkflowHistory,
  useStartWorkflowRun,
} from "@/hooks/use-workflows";
import { WorkflowRunCard } from "./WorkflowRunCard";
import { WorkflowGraph } from "./WorkflowGraph";
import { StepStatusBadge } from "./StepStatusBadge";
import type { WorkflowRun, WorkflowStatus, StepType } from "@/types/workflow";
import { toast } from "sonner";
import { Play, RefreshCw, Clock, CheckCircle, AlertCircle, Layers } from "lucide-react";

const STEP_TYPE_ICONS: Record<string, string> = {
  action:       "⚡",
  condition:    "◀▶",
  decision:     "🧠",
  input:        "📝",
  approval:     "✅",
  validation:   "🔍",
  notification: "🔔",
  delay:        "⏱",
  retry:        "🔄",
  rollback:     "↩",
};

function statusColor(status: WorkflowStatus): string {
  const map: Record<WorkflowStatus, string> = {
    draft:     "text-zinc-400",
    pending:   "text-zinc-300",
    running:   "text-orange-400",
    waiting:   "text-blue-400",
    paused:    "text-amber-400",
    retrying:  "text-amber-400",
    completed: "text-emerald-400",
    failed:    "text-red-400",
    cancelled: "text-zinc-500",
  };
  return map[status] ?? "text-zinc-400";
}

function formatDuration(startedAt?: string, completedAt?: string): string {
  if (!startedAt) return "—";
  const ms = (completedAt ? new Date(completedAt) : new Date()).getTime() - new Date(startedAt).getTime();
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;
}

// ── Run Detail Panel ──────────────────────────────────────────────────────────

function RunDetail({ runId }: { runId: string }) {
  const { data: run, isLoading } = useWorkflowRun(runId, {
    refetchInterval: ["running", "waiting", "paused", "retrying"].includes(
      (useWorkflowRun(runId).data?.status ?? ""),
    )
      ? 2000
      : undefined,
  });
  const { data: history } = useWorkflowHistory(runId);
  const { data: definitions } = useWorkflowDefinitions();

  if (isLoading) {
    return (
      <div className="space-y-3 p-1">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!run) return <div className="text-zinc-500 text-sm p-4">Run not found.</div>;

  const definition = definitions?.find((d) => d.id === run.definitionId);
  const progress =
    run.totalSteps > 0 ? Math.round((run.currentStepIndex / run.totalSteps) * 100) : run.status === "completed" ? 100 : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="font-semibold text-zinc-100">
            {definition?.name ?? run.definitionId.replace("tpl-", "").replace(/-/g, " ")}
          </h3>
          <p className="text-xs text-zinc-500 font-mono mt-0.5">{run.id}</p>
        </div>
        <Badge
          variant="outline"
          className={`capitalize ${statusColor(run.status)} border-current`}
        >
          {run.status}
        </Badge>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3 text-sm">
        <div className="bg-zinc-900 rounded-lg p-3 border border-zinc-800">
          <p className="text-zinc-500 text-xs mb-1">Progress</p>
          <p className="font-semibold text-zinc-100">{progress}%</p>
          <p className="text-zinc-600 text-xs">{run.currentStepIndex}/{run.totalSteps} steps</p>
        </div>
        <div className="bg-zinc-900 rounded-lg p-3 border border-zinc-800">
          <p className="text-zinc-500 text-xs mb-1">Duration</p>
          <p className="font-semibold text-zinc-100">{formatDuration(run.startedAt, run.completedAt)}</p>
        </div>
        <div className="bg-zinc-900 rounded-lg p-3 border border-zinc-800">
          <p className="text-zinc-500 text-xs mb-1">Steps</p>
          <p className="font-semibold text-zinc-100">{run.stepRuns.filter(s => s.status === "completed").length} done</p>
          <p className="text-zinc-600 text-xs">{run.stepRuns.filter(s => s.status === "failed").length} failed</p>
        </div>
      </div>

      {run.error && (
        <div className="bg-red-950/30 border border-red-800/40 rounded-lg p-3 text-sm text-red-400 font-mono break-all">
          {run.error}
        </div>
      )}

      <Tabs defaultValue="graph">
        <TabsList className="bg-zinc-900 border border-zinc-800">
          <TabsTrigger value="graph">Graph</TabsTrigger>
          <TabsTrigger value="steps">Steps</TabsTrigger>
          <TabsTrigger value="variables">Variables</TabsTrigger>
          <TabsTrigger value="logs">Event Log</TabsTrigger>
        </TabsList>

        {/* Graph */}
        <TabsContent value="graph" className="mt-3">
          {definition ? (
            <WorkflowGraph definition={definition} run={run} />
          ) : (
            <div className="text-zinc-500 text-sm">Definition not found for graph view.</div>
          )}
        </TabsContent>

        {/* Steps */}
        <TabsContent value="steps" className="mt-3 space-y-2">
          {run.stepRuns.length === 0 ? (
            <p className="text-zinc-500 text-sm">No steps have run yet.</p>
          ) : (
            run.stepRuns.map((sr) => (
              <div
                key={sr.id}
                className="flex items-start gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800"
              >
                <span className="text-lg">{STEP_TYPE_ICONS[sr.stepType] ?? "•"}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-zinc-200">{sr.stepName}</span>
                    <StepStatusBadge status={sr.status} type={sr.stepType as StepType} />
                    {sr.durationMs != null && (
                      <span className="text-xs text-zinc-600">{sr.durationMs}ms</span>
                    )}
                    {sr.attempts > 1 && (
                      <span className="text-xs text-amber-600">{sr.attempts} attempts</span>
                    )}
                  </div>
                  {sr.error && (
                    <p className="text-xs text-red-400 mt-1 font-mono">{sr.error}</p>
                  )}
                </div>
              </div>
            ))
          )}
        </TabsContent>

        {/* Variables */}
        <TabsContent value="variables" className="mt-3">
          {Object.keys(run.variables ?? {}).length === 0 ? (
            <p className="text-zinc-500 text-sm">No variables set.</p>
          ) : (
            <div className="rounded-lg border border-zinc-800 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-zinc-900 text-zinc-400 text-xs">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Key</th>
                    <th className="text-left px-3 py-2 font-medium">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {Object.entries(run.variables ?? {}).map(([k, v]) => (
                    <tr key={k} className="bg-zinc-950">
                      <td className="px-3 py-2 font-mono text-zinc-300">{k}</td>
                      <td className="px-3 py-2 font-mono text-zinc-400 break-all">
                        {typeof v === "object" ? JSON.stringify(v) : String(v)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* Event log */}
        <TabsContent value="logs" className="mt-3">
          <div className="space-y-1 max-h-80 overflow-y-auto pr-1">
            {!history || history.length === 0 ? (
              <p className="text-zinc-500 text-sm">No events yet.</p>
            ) : (
              history.map((entry) => (
                <div key={entry.id} className="flex gap-3 text-xs font-mono">
                  <span className="text-zinc-600 flex-shrink-0">
                    {new Date(entry.createdAt).toLocaleTimeString()}
                  </span>
                  <span className="text-zinc-400">{entry.eventType}</span>
                  {entry.fromStatus && entry.toStatus && (
                    <span className="text-zinc-600">
                      {entry.fromStatus} → {entry.toStatus}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────

export function WorkflowDashboard() {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("runs");

  const { data: runs, isLoading: runsLoading, refetch: refetchRuns } = useWorkflowRuns({ refetchInterval: 5000 });
  const { data: definitions, isLoading: defsLoading } = useWorkflowDefinitions();
  const startRun = useStartWorkflowRun();

  // Stats
  const active = runs?.filter((r) => ["running", "waiting", "paused", "retrying"].includes(r.status)).length ?? 0;
  const completed = runs?.filter((r) => r.status === "completed").length ?? 0;
  const failed = runs?.filter((r) => r.status === "failed").length ?? 0;
  const total = runs?.length ?? 0;

  const handleStartTemplate = async (definitionId: string) => {
    try {
      const result = await startRun.mutateAsync({ definitionId });
      setSelectedRunId(result.id);
      setActiveTab("runs");
      toast.success("Workflow started");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start workflow");
    }
  };

  return (
    <div className="space-y-6">
      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Runs", value: total, icon: Layers, color: "text-zinc-300" },
          { label: "Active", value: active, icon: Play, color: "text-orange-400" },
          { label: "Completed", value: completed, icon: CheckCircle, color: "text-emerald-400" },
          { label: "Failed", value: failed, icon: AlertCircle, color: "text-red-400" },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label} className="bg-zinc-900 border-zinc-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Icon className={`w-5 h-5 ${color}`} />
                <div>
                  <p className="text-xs text-zinc-500">{label}</p>
                  <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex items-center justify-between">
          <TabsList className="bg-zinc-900 border border-zinc-800">
            <TabsTrigger value="runs">Runs</TabsTrigger>
            <TabsTrigger value="templates">Templates</TabsTrigger>
          </TabsList>
          <Button
            variant="outline"
            size="sm"
            className="border-zinc-700 text-zinc-400 hover:text-zinc-200"
            onClick={() => refetchRuns()}
          >
            <RefreshCw className="w-3 h-3 mr-1" />
            Refresh
          </Button>
        </div>

        {/* Runs tab */}
        <TabsContent value="runs" className="mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Run list */}
            <div className="lg:col-span-2 space-y-3">
              {runsLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-28 w-full" />
                ))
              ) : !runs || runs.length === 0 ? (
                <div className="text-center py-12 text-zinc-500">
                  <Clock className="w-8 h-8 mx-auto mb-3 opacity-40" />
                  <p className="text-sm">No workflow runs yet.</p>
                  <p className="text-xs mt-1">Go to the Templates tab to start one.</p>
                </div>
              ) : (
                runs.map((run) => (
                  <WorkflowRunCard
                    key={run.id}
                    run={run}
                    selected={run.id === selectedRunId}
                    onClick={() => setSelectedRunId(run.id === selectedRunId ? null : run.id)}
                  />
                ))
              )}
            </div>

            {/* Detail panel */}
            <div className="lg:col-span-3">
              {selectedRunId ? (
                <Card className="bg-zinc-900 border-zinc-800">
                  <CardContent className="p-5">
                    <RunDetail runId={selectedRunId} />
                  </CardContent>
                </Card>
              ) : (
                <div className="flex items-center justify-center h-48 text-zinc-600 text-sm rounded-lg border border-zinc-800 border-dashed">
                  Select a run to view details
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Templates tab */}
        <TabsContent value="templates" className="mt-4">
          {defsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-36 w-full" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(definitions ?? []).map((def) => (
                <Card key={def.id} className="bg-zinc-900 border-zinc-800 hover:border-zinc-700 transition-colors">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-sm font-semibold text-zinc-200">{def.name}</CardTitle>
                      <Badge variant="outline" className="text-xs text-zinc-400 border-zinc-700 flex-shrink-0">
                        v{def.version}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-zinc-500 leading-relaxed">{def.description}</p>
                    <div className="flex flex-wrap gap-1">
                      {(def.tags ?? []).map((tag) => (
                        <Badge key={tag} variant="outline" className="text-[10px] text-zinc-600 border-zinc-800">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-zinc-600">
                        {def.steps?.length ?? 0} step{(def.steps?.length ?? 0) !== 1 ? "s" : ""}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs border-[#E8700A]/40 text-[#E8700A] hover:bg-[#E8700A]/10"
                        onClick={() => handleStartTemplate(def.id)}
                        disabled={startRun.isPending}
                      >
                        <Play className="w-3 h-3 mr-1" />
                        Run
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
