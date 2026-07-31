import { useState, useMemo, useEffect } from "react";
import {
  Rocket, Play, RefreshCw, AlertCircle, ChevronDown,
  CheckCircle2, XCircle, AlertTriangle, ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { useSearch, useLocation } from "wouter";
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
import { useCredentials } from "@/hooks/use-credentials";
import { useProjectSettings } from "@/hooks/use-repositories";
import type { Credential } from "@/types/credential";

// ─── Pre-flight checklist ─────────────────────────────────────────────────────

interface PreflightItem {
  id: string;
  label: string;
  status: "ok" | "warn" | "fail" | "loading";
  detail?: string;
  actionLabel?: string;
  actionHref?: string;
}

function PreflightIcon({ status }: { status: PreflightItem["status"] }) {
  if (status === "loading") return <RefreshCw className="w-3.5 h-3.5 animate-spin text-zinc-500" />;
  if (status === "ok")      return <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />;
  if (status === "warn")    return <AlertTriangle className="w-3.5 h-3.5 text-yellow-400" />;
  return <XCircle className="w-3.5 h-3.5 text-red-400" />;
}

function PreflightChecklist({ items }: { items: PreflightItem[] }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 divide-y divide-zinc-800">
      {items.map((item) => (
        <div key={item.id} className="flex items-start gap-3 px-4 py-2.5">
          <PreflightIcon status={item.status} />
          <div className="flex-1 min-w-0">
            <p className={`text-xs font-medium ${
              item.status === "fail" ? "text-red-300" :
              item.status === "warn" ? "text-yellow-300" :
              item.status === "ok"   ? "text-green-300" : "text-zinc-400"
            }`}>{item.label}</p>
            {item.detail && (
              <p className="text-[10px] text-zinc-500 mt-0.5 leading-relaxed">{item.detail}</p>
            )}
          </div>
          {item.actionLabel && item.actionHref && (
            <a
              href={item.actionHref}
              className="shrink-0 flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 font-medium"
            >
              {item.actionLabel}
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Build preflight items from live data ─────────────────────────────────────

function buildPreflightItems(opts: {
  credentials: Credential[] | undefined;
  credsLoading: boolean;
  repoLinked: boolean | undefined;
  repoLoading: boolean;
  projectSelected: boolean;
  payloadStatus: "READY" | "INCOMPLETE" | undefined;
  missingRequirements: string[];
}): PreflightItem[] {
  const { credentials, credsLoading, repoLinked, repoLoading, projectSelected, payloadStatus, missingRequirements } = opts;

  // Credential check
  const hasVercel = credentials?.some(c => c.provider === "vercel");
  const hasRender = credentials?.some(c => c.provider === "render");
  const hasNeon   = credentials?.some(c => c.provider === "neon");
  const credCount = [hasVercel, hasRender, hasNeon].filter(Boolean).length;

  // Check for invalid (failed test) credentials — Neon org_id mismatches show up here.
  const invalidNeon   = credentials?.find(c => c.provider === "neon"   && c.status === "invalid");
  const invalidVercel = credentials?.find(c => c.provider === "vercel" && c.status === "invalid");
  const invalidRender = credentials?.find(c => c.provider === "render" && c.status === "invalid");
  const anyInvalid    = invalidNeon ?? invalidVercel ?? invalidRender;

  let credStatus: PreflightItem["status"] = "loading";
  let credDetail = "";
  if (!credsLoading) {
    if (credCount === 0) {
      credStatus = "fail";
      credDetail = "Add at least one provider credential in the Vault to deploy.";
    } else if (anyInvalid) {
      // One or more saved credentials failed their last connection test.
      const names = [
        invalidVercel && "Vercel",
        invalidRender && "Render",
        invalidNeon   && "Neon",
      ].filter(Boolean).join(", ");
      credStatus = "fail";
      // Surface the stored test message when only one provider is invalid (most helpful for Neon org_id errors).
      const hint = [invalidVercel, invalidRender, invalidNeon].filter(Boolean).length === 1
        ? (anyInvalid.testMessage ?? "Re-test the credential in the Vault.")
        : "Re-test the highlighted credentials in the Vault.";
      credDetail = `${names} credential${names.includes(",") ? "s" : ""} failed the last connection test — ${hint}`;
    } else if (credCount < 3) {
      const missing = [!hasVercel && "Vercel", !hasRender && "Render", !hasNeon && "Neon"].filter(Boolean).join(", ");
      credStatus = "warn";
      credDetail = `Missing: ${missing}. Those steps will be skipped during deployment.`;
    } else {
      credStatus = "ok";
      credDetail = "Vercel, Render, and Neon credentials are present.";
    }
  }

  // Repo check
  let repoStatus: PreflightItem["status"] = "loading";
  let repoDetail = "";
  if (!projectSelected) {
    repoStatus = "warn";
    repoDetail = "Select a project to check its repository connection.";
  } else if (!repoLoading) {
    if (repoLinked) {
      repoStatus = "ok";
      repoDetail = "A GitHub repository is connected to this project.";
    } else {
      repoStatus = "warn";
      repoDetail = "No repo linked — providers will create a project without a Git connection.";
    }
  }

  // Payload / plan check
  let planStatus: PreflightItem["status"] = "warn";
  let planDetail = "";
  if (!projectSelected) {
    planStatus = "warn";
    planDetail = "Select a project to check its deployment plan.";
  } else if (payloadStatus === "READY") {
    planStatus = "ok";
    planDetail = "All required fields are resolved.";
  } else if (payloadStatus === "INCOMPLETE") {
    planStatus = "warn";
    planDetail = `Missing answers: ${missingRequirements.join(", ")}. Deployment will proceed with detected defaults.`;
  } else {
    planDetail = "No deployment plan yet — run analysis from the Readiness page first.";
  }

  return [
    {
      id:          "credentials",
      label:       "Provider credentials",
      status:      credStatus,
      detail:      credDetail,
      actionLabel: credCount === 0 ? "Open Vault" : undefined,
      actionHref:  credCount === 0 ? "#/vault" : undefined,
    },
    {
      id:     "repo",
      label:  "Repository connection",
      status: repoStatus,
      detail: repoDetail,
    },
    {
      id:     "plan",
      label:  "Deployment plan",
      status: planStatus,
      detail: planDetail,
    },
  ];
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DeploymentRunPage() {
  const search = useSearch();
  const [, navigate] = useLocation();

  // Read ?project= from URL to allow pre-selection from the readiness page
  const preselectedProjectId = useMemo(() => {
    const params = new URLSearchParams(search);
    return params.get("project") ?? null;
  }, [search]);

  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(preselectedProjectId);

  // Sync pre-selected project when URL param changes
  useEffect(() => {
    if (preselectedProjectId) setSelectedProjectId(preselectedProjectId);
  }, [preselectedProjectId]);

  // Projects list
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

  // Plan + questions for the selected project
  const { data: structuredPlan } = useStructuredPlan(selectedProjectId ?? "");
  const { data: smartQuestions = [] } = useSmartQuestions(selectedProjectId ?? "");

  const deploymentPayload = useMemo(
    () => structuredPlan ? generateDeploymentPayload(structuredPlan, smartQuestions, {}) : undefined,
    [structuredPlan, smartQuestions],
  );

  // Pre-flight data
  const { data: credentials, isLoading: credsLoading } = useCredentials();
  const { data: projectSettingsData, isLoading: repoLoading } = useProjectSettings(selectedProjectId ?? "");
  const repoLinked = projectSettingsData
    ? !!(projectSettingsData.repository || projectSettingsData.settings?.repositoryId)
    : undefined;

  const preflightItems = buildPreflightItems({
    credentials,
    credsLoading,
    repoLinked,
    repoLoading: !!selectedProjectId && repoLoading,
    projectSelected: !!selectedProjectId,
    payloadStatus: deploymentPayload?.status,
    missingRequirements: deploymentPayload?.missingRequirements ?? [],
  });

  const hasNoCreds = !credsLoading && (credentials?.length === 0);

  // "Deploy backend" is available when Render was skipped/failed in a previous run
  // but a repo has since been linked. It starts a new backend-only run.
  const hasRenderCred = credentials?.some(c => c.provider === "render");
  const canDeployBackend =
    !!displayRun &&
    isTerminalStatus(displayRun.status) &&
    !displayRun.backendUrl &&
    !!hasRenderCred &&
    !!repoLinked;

  // Mutations
  const startMutation = useStartDeployment();
  const cancelMutation = useCancelDeployment();
  const retryMutation = useRetryDeployment();

  async function handleStart() {
    if (!selectedProjectId) {
      toast.error("Select a project first");
      return;
    }
    if (hasNoCreds) {
      toast.error("Add at least one provider credential in the Vault before deploying");
      return;
    }
    if (deploymentPayload?.status === "INCOMPLETE" && deploymentPayload.missingRequirements.length > 0) {
      toast.warning(
        `Deploying with incomplete plan — missing: ${deploymentPayload.missingRequirements.join(", ")}`,
        { duration: 5000 },
      );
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

  async function handleDeployBackend() {
    if (!selectedProjectId) {
      toast.error("Select a project first");
      return;
    }
    try {
      const run = await startMutation.mutateAsync({
        projectId: selectedProjectId,
        payload: deploymentPayload,
        steps: ["backend"],
      });
      setActiveRunId(run.id);
      toast.success("Backend deployment started");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start backend deployment");
    }
  }

  function handleSelectProject(id: string) {
    setSelectedProjectId(id);
    // Keep URL clean — replace ?project= param
    navigate(`/deploy?project=${id}`, { replace: true });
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
                  onClick={() => handleSelectProject(p.id)}
                >
                  {p.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            size="sm"
            onClick={handleStart}
            disabled={startMutation.isPending || !selectedProjectId || hasNoCreds}
            className="gap-2 text-xs"
            title={hasNoCreds ? "Add credentials in the Vault before deploying" : undefined}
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
              <div className="text-center py-8 px-4">
                <Rocket className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">No deployments yet</p>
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
                      run.status === "completed"  ? "text-green-400" :
                      run.status === "failed"     ? "text-red-400" :
                      run.status === "cancelled"  ? "text-slate-500" :
                      "text-primary animate-pulse"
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
            /* Empty state — show preflight checklist */
            <div className="flex-1 overflow-y-auto p-6">
              <div className="max-w-md mx-auto space-y-5">
                <div className="text-center">
                  <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
                    <Rocket className="w-7 h-7 text-primary" />
                  </div>
                  <h3 className="text-base font-semibold mb-1">Ready to deploy?</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Check the requirements below, then select a project and click{" "}
                    <span className="text-primary font-medium">Deploy Now</span>.
                  </p>
                </div>

                <PreflightChecklist items={preflightItems} />

                {hasNoCreds && (
                  <Card className="border-red-500/30 bg-red-500/5">
                    <CardContent className="pt-4 pb-3">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-semibold text-red-300">Credentials required</p>
                          <p className="text-[11px] text-red-300/70 mt-0.5">
                            Go to <strong>Vault</strong> in the sidebar and add your Vercel, Render,
                            or Neon API tokens. At least one is required to deploy.
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                <div className="text-[10px] text-muted-foreground/50 text-center font-mono space-y-1">
                  <p>Vercel — frontend hosting</p>
                  <p>Render — backend / API server</p>
                  <p>Neon — PostgreSQL database</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 grid grid-cols-2 gap-0">
              {/* Left column: Status + Summary + Preflight */}
              <div className="border-r p-4 overflow-y-auto space-y-4">
                <DeploymentStatusCard
                  run={displayRun}
                  onCancel={!isTerminalStatus(displayRun.status) ? handleCancel : undefined}
                  onRetry={isTerminalStatus(displayRun.status) ? () => handleRetry(displayRun.id) : undefined}
                  onDeployBackend={canDeployBackend ? handleDeployBackend : undefined}
                  cancelling={cancelMutation.isPending}
                  retrying={retryMutation.isPending}
                  deployingBackend={startMutation.isPending}
                />
                {isTerminalStatus(displayRun.status) && (
                  <DeploymentSummary run={displayRun} />
                )}
                {/* Preflight always visible in run view */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Pre-flight Status
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <PreflightChecklist items={preflightItems} />
                  </CardContent>
                </Card>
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
