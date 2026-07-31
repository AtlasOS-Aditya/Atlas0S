import { useState } from "react";
import {
  RefreshCw, Rocket, AlertTriangle, CheckCircle2, HelpCircle,
  BarChart3, List, FileText, ChevronDown,
} from "lucide-react";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { ReadinessScore, CategoryBar } from "./ReadinessScore";
import { DeploymentChecklist } from "./DeploymentChecklist";
import { SmartQuestions } from "./SmartQuestions";
import { DeploymentSummaryCard } from "./DeploymentSummaryCard";
import {
  useReadiness,
  useAnswerQuestion,
  useReanalyze,
} from "@/hooks/use-deployment";

// ─── Project selector ─────────────────────────────────────────────────────────

interface Project { id: string; name: string }

function ProjectSelector({
  projects,
  selected,
  onChange,
}: {
  projects: Project[];
  selected: string | null;
  onChange: (id: string) => void;
}) {
  if (!projects.length) {
    return (
      <div className="text-sm text-zinc-500 px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-md">
        No projects found — create a project first.
      </div>
    );
  }
  return (
    <div className="relative inline-block">
      <select
        value={selected ?? ""}
        onChange={e => onChange(e.target.value)}
        className="appearance-none bg-zinc-900 border border-zinc-700 text-white text-sm rounded-md pl-3 pr-8 py-2 focus:outline-none focus:border-primary cursor-pointer min-w-[220px]"
      >
        <option value="" disabled>Select a project…</option>
        {projects.map(p => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
    </div>
  );
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  icon: Icon, label, value, color = "text-zinc-200",
}: {
  icon:   React.ComponentType<{ className?: string }>;
  label:  string;
  value:  string | number;
  color?: string;
}) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 flex items-center gap-3">
      <Icon className={cn("w-5 h-5", color)} />
      <div>
        <p className="text-xs text-zinc-500">{label}</p>
        <p className={cn("text-lg font-bold tabular-nums", color)}>{value}</p>
      </div>
    </div>
  );
}

// ─── Tab bar ─────────────────────────────────────────────────────────────────

type Tab = "overview" | "checklist" | "questions" | "summary";
const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview",  label: "Overview",   icon: BarChart3  },
  { id: "checklist", label: "Checklist",  icon: List       },
  { id: "questions", label: "Questions",  icon: HelpCircle },
  { id: "summary",   label: "Summary",    icon: FileText   },
];

// ─── Main component ───────────────────────────────────────────────────────────

interface DeploymentDashboardProps {
  projects: Project[];
}

export function DeploymentDashboard({ projects }: DeploymentDashboardProps) {
  const [, navigate] = useLocation();
  const [projectId, setProjectId] = useState<string | null>(
    projects.length === 1 ? projects[0].id : null,
  );
  const [tab, setTab] = useState<Tab>("overview");

  const { data, isLoading, error, refetch } = useReadiness(projectId);
  const answerMutation   = useAnswerQuestion(projectId ?? "");
  const reanalyzeMutation = useReanalyze(projectId ?? "");

  const report    = data?.report;
  const questions = data?.questions ?? [];
  const summary   = data?.summary;
  const missing   = data?.missingInfo;

  const blockerCount    = report?.blockers.length ?? 0;
  const warningCount    = report?.warnings.length ?? 0;
  const pendingQCount   = questions.filter(q => !q.answered).length;
  const score           = report?.overallScore ?? 0;
  const deployReady     = score >= 100;

  const handleAnswer = async (questionId: string, answer: string) => {
    await answerMutation.mutateAsync({ questionId, answer });
  };

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Top bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <ProjectSelector
          projects={projects}
          selected={projectId}
          onChange={id => { setProjectId(id); setTab("overview"); }}
        />
        {projectId && (
          <button
            onClick={() => reanalyzeMutation.mutate()}
            disabled={reanalyzeMutation.isPending || isLoading}
            className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-sm transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", (reanalyzeMutation.isPending || isLoading) && "animate-spin")} />
            Re-analyze
          </button>
        )}
        <div className="flex-1" />
        {/* Deploy button — navigates to /deploy with project pre-selected */}
        <button
          disabled={!projectId}
          onClick={() => projectId && navigate(`/deploy?project=${projectId}`)}
          className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-semibold transition-colors",
            deployReady && projectId
              ? "bg-green-600 hover:bg-green-500 text-white cursor-pointer"
              : projectId
              ? "bg-zinc-700 hover:bg-zinc-600 text-zinc-200 cursor-pointer"
              : "bg-zinc-800 text-zinc-500 cursor-not-allowed",
          )}
          title={
            !projectId      ? "Select a project first" :
            deployReady     ? "Fully ready — deploy now!" :
            `Score ${score}% — deploy anyway (incomplete plan)`
          }
        >
          <Rocket className="w-4 h-4" />
          {deployReady ? "Deploy Now" : projectId ? `Deploy (${score}% ready)` : "Deploy Now"}
        </button>
      </div>

      {/* No project selected */}
      {!projectId && (
        <div className="flex-1 flex items-center justify-center text-zinc-500">
          <div className="text-center space-y-2">
            <Rocket className="w-10 h-10 mx-auto opacity-30" />
            <p className="text-sm">Select a project to analyze deployment readiness</p>
          </div>
        </div>
      )}

      {/* Loading */}
      {projectId && isLoading && (
        <div className="flex-1 flex items-center justify-center text-zinc-500">
          <div className="text-center space-y-2">
            <RefreshCw className="w-8 h-8 mx-auto animate-spin opacity-40" />
            <p className="text-sm">Analyzing deployment readiness…</p>
          </div>
        </div>
      )}

      {/* Error */}
      {projectId && error && !isLoading && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-3">
            <AlertTriangle className="w-8 h-8 mx-auto text-red-500" />
            <p className="text-sm text-red-400">{error.message}</p>
            <button
              onClick={() => refetch()}
              className="px-3 py-1.5 bg-zinc-800 text-zinc-300 rounded text-sm hover:bg-zinc-700"
            >Retry</button>
          </div>
        </div>
      )}

      {/* Content */}
      {projectId && report && !isLoading && (
        <>
          {/* Stat cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 flex-shrink-0">
            <StatCard icon={BarChart3} label="Readiness Score" value={`${score}/100`}
              color={score >= 90 ? "text-green-400" : score >= 70 ? "text-yellow-400" : score >= 40 ? "text-orange-400" : "text-red-400"} />
            <StatCard icon={AlertTriangle} label="Blockers" value={blockerCount}
              color={blockerCount === 0 ? "text-green-400" : "text-red-400"} />
            <StatCard icon={AlertTriangle} label="Warnings" value={warningCount}
              color={warningCount === 0 ? "text-green-400" : "text-yellow-400"} />
            <StatCard icon={HelpCircle} label="Pending Questions" value={pendingQCount}
              color={pendingQCount === 0 ? "text-green-400" : "text-zinc-300"} />
          </div>

          {/* Missing info banner */}
          {missing && (missing.hostingSelection || missing.databaseSelection) && (
            <div className="flex-shrink-0 flex items-start gap-2 px-3 py-2.5 bg-orange-500/10 border border-orange-500/20 rounded-lg">
              <AlertTriangle className="w-4 h-4 text-orange-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-orange-300">
                <span className="font-semibold">Missing critical information: </span>
                {[
                  missing.hostingSelection  && "hosting provider",
                  missing.databaseSelection && "database selection",
                  missing.repositoryUrl     && "repository URL",
                  missing.envVars           && "environment variables",
                ].filter(Boolean).join(", ")}.{" "}
                Answer the questions below to increase your readiness score.
              </p>
            </div>
          )}

          {/* Tab bar */}
          <div className="flex gap-1 border-b border-zinc-800 flex-shrink-0">
            {TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                  tab === t.id
                    ? "border-primary text-primary"
                    : "border-transparent text-zinc-400 hover:text-zinc-200",
                )}
              >
                <t.icon className="w-3.5 h-3.5" />
                {t.label}
                {t.id === "questions" && pendingQCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 bg-orange-500/20 text-orange-400 text-[10px] rounded-full font-bold">
                    {pendingQCount}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {tab === "overview" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-4">
                {/* Score dial */}
                <div className="flex flex-col items-center gap-4 bg-zinc-900 border border-zinc-800 rounded-lg p-6">
                  <ReadinessScore score={score} size="lg" />
                  <div className="w-full space-y-3">
                    {report.categories.map(cat => (
                      <CategoryBar key={cat.name} {...cat} />
                    ))}
                  </div>
                </div>

                {/* Blockers + warnings */}
                <div className="lg:col-span-2 space-y-4">
                  {blockerCount === 0 && warningCount === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center space-y-3 py-8">
                      <CheckCircle2 className="w-10 h-10 text-green-500" />
                      <p className="text-white font-semibold">No blockers or warnings!</p>
                      <p className="text-zinc-400 text-sm">Answer remaining questions to reach 100%.</p>
                    </div>
                  ) : (
                    <DeploymentChecklist items={[...report.blockers, ...report.warnings, ...report.improvements]} />
                  )}
                </div>
              </div>
            )}

            {tab === "checklist" && (
              <div className="pb-4">
                <DeploymentChecklist items={report.checklist} showAll />
              </div>
            )}

            {tab === "questions" && (
              <div className="pb-4">
                <SmartQuestions
                  questions={questions}
                  onAnswer={handleAnswer}
                  isAnswering={answerMutation.isPending}
                />
              </div>
            )}

            {tab === "summary" && summary && (
              <div className="pb-4">
                <DeploymentSummaryCard summary={summary} />
              </div>
            )}

            {tab === "summary" && !summary && (
              <div className="flex items-center justify-center py-12 text-zinc-500 text-sm">
                No summary available yet. Run analysis first.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
