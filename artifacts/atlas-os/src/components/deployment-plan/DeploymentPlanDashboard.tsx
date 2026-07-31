import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Rocket,
  RefreshCw,
  Sparkles,
  LayoutDashboard,
  CheckSquare,
  ShieldAlert,
  DollarSign,
  KeyRound,
  Server,
  History,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useLatestPlan, usePlanHistory, useGeneratePlan, useRefreshPlan } from "@/hooks/use-deployment-plan";
import { useStructuredPlan } from "@/hooks/use-structured-plan";
import { PlanProjectSummary } from "./PlanProjectSummary";
import { PlanProviderCard } from "./PlanProviderCard";
import { PlanChecklist } from "./PlanChecklist";
import { PlanEnvVars } from "./PlanEnvVars";
import { PlanCostEstimate } from "./PlanCostEstimate";
import { PlanRiskAnalysis } from "./PlanRiskAnalysis";
import { PlanExportButtons } from "./PlanExportButtons";
import { MissingFieldsCard } from "./MissingFieldsCard";

interface Project {
  id: string;
  name: string;
}

interface Props {
  projects: Project[];
}

export function DeploymentPlanDashboard({ projects }: Props) {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const planQuery = useLatestPlan(selectedProjectId);
  const historyQuery = usePlanHistory(selectedProjectId);
  const generateMutation = useGeneratePlan(selectedProjectId);
  const structuredPlanQuery = useStructuredPlan(selectedProjectId);
  const { refresh: refreshPlan, phase: refreshPhase, isPending: isRefreshing } = useRefreshPlan(selectedProjectId);

  const plan = planQuery.data;
  const isLoading = planQuery.isLoading;
  const history = historyQuery.data;
  const structuredPlan = structuredPlanQuery.data;

  const handleGenerate = () => {
    if (!selectedProjectId) return;
    generateMutation.mutate(undefined, {
      onSuccess: () => toast.success("Deployment plan generated successfully"),
      onError: (err) => toast.error(err.message ?? "Failed to generate plan"),
    });
  };

  const handleRefreshPlan = async () => {
    if (!selectedProjectId) return;
    try {
      await refreshPlan();
      toast.success("Plan refreshed — analysis complete and plan rebuilt");
    } catch (err: unknown) {
      toast.error((err as Error)?.message ?? "Refresh failed");
    }
  };

  const refreshLabel =
    refreshPhase === "analyzing"
      ? "Analyzing…"
      : refreshPhase === "building"
      ? "Building plan…"
      : refreshPhase === "done"
      ? "Done!"
      : "Refresh Plan";

  const criticalRisks = plan?.risks.filter((r) => r.severity === "critical").length ?? 0;
  const highRisks = plan?.risks.filter((r) => r.severity === "high").length ?? 0;
  const missingEnvVars = plan?.envVars.filter((v) => v.missing).length ?? 0;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Rocket className="w-5 h-5 text-primary" />
            Deployment Planner
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Generate a complete deployment plan from your project intelligence.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Project selector */}
          <Select value={selectedProjectId ?? ""} onValueChange={(v) => setSelectedProjectId(v || null)}>
            <SelectTrigger className="w-52 h-8 text-sm">
              <SelectValue placeholder="Select a project..." />
            </SelectTrigger>
            <SelectContent>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Refresh Plan button — analyze + generate in one click */}
          <Button
            size="sm"
            variant="secondary"
            className="h-8 gap-1.5"
            onClick={handleRefreshPlan}
            disabled={!selectedProjectId || isRefreshing || generateMutation.isPending}
            title="Re-run analysis then regenerate the deployment plan"
          >
            {isRefreshing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Zap className="w-3.5 h-3.5" />
            )}
            {refreshLabel}
          </Button>

          {/* Generate button */}
          <Button
            size="sm"
            className="h-8 gap-1.5"
            onClick={handleGenerate}
            disabled={!selectedProjectId || generateMutation.isPending || isRefreshing}
          >
            {generateMutation.isPending ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {plan ? "Regenerate Plan" : "Generate Deployment Plan"}
          </Button>

          {/* Deploy button — always disabled */}
          <Button size="sm" variant="outline" className="h-8 gap-1.5 opacity-40 cursor-not-allowed" disabled>
            <Rocket className="w-3.5 h-3.5" />
            Deploy (Mission 10)
          </Button>
        </div>
      </div>

      {/* ── Empty state ────────────────────────────────────────────────────── */}
      {!selectedProjectId && (
        <div className="flex flex-col items-center justify-center flex-1 py-20 text-center">
          <Rocket className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="text-muted-foreground">Select a project to get started</p>
          <p className="text-sm text-muted-foreground/60 mt-1">
            The planner will analyze your project intelligence and generate a complete deployment plan.
          </p>
        </div>
      )}

      {/* ── No plan yet ───────────────────────────────────────────────────── */}
      {selectedProjectId && !isLoading && !plan && (
        <div className="flex flex-col items-center justify-center flex-1 py-20 text-center">
          <Sparkles className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="text-muted-foreground">No deployment plan yet</p>
          <p className="text-sm text-muted-foreground/60 mt-1 mb-4">
            Click "Generate Deployment Plan" to create your first plan.
          </p>
          <Button size="sm" onClick={handleGenerate} disabled={generateMutation.isPending}>
            {generateMutation.isPending ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 mr-1.5" />
            )}
            Generate Deployment Plan
          </Button>
        </div>
      )}

      {/* ── Loading ───────────────────────────────────────────────────────── */}
      {selectedProjectId && isLoading && (
        <div className="flex items-center justify-center flex-1 py-20">
          <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {/* ── Plan content ──────────────────────────────────────────────────── */}
      {plan && (
        <div className="flex-1 min-h-0 space-y-4">
          {/* Stat bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard
              label="Confidence"
              value={`${plan.overallConfidence}%`}
              color={plan.overallConfidence >= 80 ? "text-green-400" : plan.overallConfidence >= 50 ? "text-yellow-400" : "text-red-400"}
            />
            <StatCard
              label="Providers"
              value={String(plan.recommendations.length)}
              color="text-blue-400"
            />
            <StatCard
              label="Risks"
              value={String(plan.risks.length)}
              color={criticalRisks > 0 ? "text-red-400" : highRisks > 0 ? "text-orange-400" : "text-green-400"}
              badge={criticalRisks > 0 ? `${criticalRisks} critical` : undefined}
            />
            <StatCard
              label="Missing Vars"
              value={String(missingEnvVars)}
              color={missingEnvVars > 0 ? "text-orange-400" : "text-green-400"}
            />
          </div>

          {/* Export + status row */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={
                  plan.status === "ready"
                    ? "text-green-400 border-green-400/30"
                    : plan.status === "exported"
                    ? "text-blue-400 border-blue-400/30"
                    : "text-yellow-400 border-yellow-400/30"
                }
              >
                {plan.status}
              </Badge>
              <span className="text-xs text-muted-foreground">
                Generated {new Date(plan.generatedAt).toLocaleString()}
              </span>
            </div>
            <PlanExportButtons planId={plan.id} projectId={selectedProjectId!} />
          </div>

          {/* Tabs */}
          <Tabs defaultValue="overview" className="space-y-4">
            <TabsList className="h-8">
              <TabsTrigger value="overview" className="text-xs gap-1.5">
                <LayoutDashboard className="w-3.5 h-3.5" /> Overview
              </TabsTrigger>
              <TabsTrigger value="providers" className="text-xs gap-1.5">
                <Server className="w-3.5 h-3.5" /> Providers
              </TabsTrigger>
              <TabsTrigger value="checklist" className="text-xs gap-1.5">
                <CheckSquare className="w-3.5 h-3.5" /> Checklist
              </TabsTrigger>
              <TabsTrigger value="env-vars" className="text-xs gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                Env Vars
                {missingEnvVars > 0 && (
                  <Badge variant="destructive" className="text-xs h-4 px-1 ml-1">
                    {missingEnvVars}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="cost" className="text-xs gap-1.5">
                <DollarSign className="w-3.5 h-3.5" /> Cost
              </TabsTrigger>
              <TabsTrigger value="risks" className="text-xs gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Risks
                {criticalRisks > 0 && (
                  <Badge variant="destructive" className="text-xs h-4 px-1 ml-1">
                    {criticalRisks}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="history" className="text-xs gap-1.5">
                <History className="w-3.5 h-3.5" /> History
              </TabsTrigger>
            </TabsList>

            {/* ── Overview ──────────────────────────────────────────────────── */}
            <TabsContent value="overview" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <PlanProjectSummary summary={plan.projectSummary} />
                <PlanCostEstimate costEstimate={plan.costEstimate} />
              </div>
              <PlanRiskAnalysis risks={plan.risks.slice(0, 4)} />
            </TabsContent>

            {/* ── Providers ─────────────────────────────────────────────────── */}
            <TabsContent value="providers" className="space-y-3">
              {structuredPlan && (
                <MissingFieldsCard
                  missingFields={structuredPlan.missingFields ?? []}
                  confidence={structuredPlan.confidence}
                />
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {plan.recommendations.map((rec) => (
                  <PlanProviderCard key={rec.role} recommendation={rec} />
                ))}
              </div>
            </TabsContent>

            {/* ── Checklist ─────────────────────────────────────────────────── */}
            <TabsContent value="checklist">
              <PlanChecklist steps={plan.steps} />
            </TabsContent>

            {/* ── Env Vars ──────────────────────────────────────────────────── */}
            <TabsContent value="env-vars">
              <PlanEnvVars envVars={plan.envVars} />
            </TabsContent>

            {/* ── Cost ──────────────────────────────────────────────────────── */}
            <TabsContent value="cost">
              <PlanCostEstimate costEstimate={plan.costEstimate} />
            </TabsContent>

            {/* ── Risks ─────────────────────────────────────────────────────── */}
            <TabsContent value="risks">
              <PlanRiskAnalysis risks={plan.risks} />
            </TabsContent>

            {/* ── History ───────────────────────────────────────────────────── */}
            <TabsContent value="history">
              <HistoryTab
                history={history?.history ?? []}
                plans={history?.plans ?? []}
                onSelectPlan={() => {}}
              />
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  color,
  badge,
}: {
  label: string;
  value: string;
  color: string;
  badge?: string;
}) {
  return (
    <div className="rounded-lg border border-border/50 bg-muted/10 p-3">
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      <div className="flex items-center gap-2">
        <p className={`text-xl font-bold font-mono ${color}`}>{value}</p>
        {badge && (
          <Badge variant="outline" className="text-xs text-red-400 border-red-400/30">
            {badge}
          </Badge>
        )}
      </div>
    </div>
  );
}

// ─── History Tab ──────────────────────────────────────────────────────────────

function HistoryTab({
  history,
  plans,
  onSelectPlan,
}: {
  history: Array<{ id: string; action: string; createdAt: string; planId: string }>;
  plans: Array<{ id: string; overallConfidence: number; readinessScore: number; generatedAt: string; status: string }>;
  onSelectPlan: (planId: string) => void;
}) {
  if (plans.length === 0) {
    return (
      <div className="flex flex-col items-center py-12 text-center">
        <History className="w-8 h-8 text-muted-foreground/30 mb-2" />
        <p className="text-sm text-muted-foreground">No plan history yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {plans.map((p) => (
        <div
          key={p.id}
          className="rounded-lg border border-border/40 bg-muted/10 px-4 py-3 flex items-center justify-between gap-4"
        >
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <code className="text-xs font-mono text-muted-foreground">{p.id.slice(0, 8)}</code>
              <Badge
                variant="outline"
                className={
                  p.status === "ready"
                    ? "text-green-400 border-green-400/30 text-xs"
                    : p.status === "exported"
                    ? "text-blue-400 border-blue-400/30 text-xs"
                    : "text-yellow-400 border-yellow-400/30 text-xs"
                }
              >
                {p.status}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {new Date(p.generatedAt).toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-4 text-right">
            <div>
              <p className="text-xs text-muted-foreground">Confidence</p>
              <p className="text-sm font-bold font-mono">{p.overallConfidence}%</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Readiness</p>
              <p className="text-sm font-bold font-mono">{p.readinessScore}%</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
