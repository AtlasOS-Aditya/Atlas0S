/**
 * M-012A.1 — Structured Deployment Plan View
 *
 * Read-only display of the StructuredDeploymentPlan returned by
 * POST /api/v1/projects/:id/deployment-plan/structured.
 *
 * Reuses existing Atlas OS design primitives: Card, Badge, Progress,
 * Skeleton, Separator. No deployment actions — visualisation only.
 */
import { useState, useMemo } from "react";
import { RefreshCw, Layers, Globe, Server, Database, KeyRound, ListOrdered, BarChart3, Rocket } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { useStructuredPlan, useRefreshStructuredPlan } from "@/hooks/use-structured-plan";
import { useSmartQuestions } from "@/hooks/use-smart-questions";
import { generateDeploymentPayload } from "@/lib/deployment-payload-generator";
import { SmartQuestionsPanel } from "./SmartQuestionsPanel";
import { DeploymentPayloadPanel } from "./DeploymentPayloadPanel";
import { MissingFieldsCard } from "./MissingFieldsCard";
import type {
  StructuredDeploymentPlan,
  StructuredProviderOption,
  DetectedOrUnknown,
} from "@/types/deployment-plan";

// ─── Unknown sentinel helper ──────────────────────────────────────────────────

function Val({ v }: { v: DetectedOrUnknown | null | undefined }) {
  if (!v || v === "UNKNOWN") {
    return <span className="text-muted-foreground/40 italic font-normal">Unknown</span>;
  }
  return <span className="font-mono">{v}</span>;
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-border/50 bg-card/50">
      <CardHeader className="pb-3 pt-4 px-4">
        <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <Icon className="w-3.5 h-3.5" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4">{children}</CardContent>
    </Card>
  );
}

// ─── Field row ────────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between items-start gap-4 py-1.5 border-b border-border/30 last:border-0">
      <span className="text-xs text-muted-foreground shrink-0 w-36">{label}</span>
      <span className="text-sm text-right">{children}</span>
    </div>
  );
}

// ─── Provider chip ────────────────────────────────────────────────────────────

function ProviderChip({ rec }: { rec: StructuredProviderOption }) {
  return (
    <div className="mt-3 rounded-md border border-primary/20 bg-primary/5 px-3 py-2">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs text-muted-foreground">Recommended Provider</span>
        <Badge variant="outline" className="text-primary border-primary/30 text-xs">
          {rec.recommended}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{rec.reason}</p>
      {rec.alternatives.length > 0 && (
        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
          <span className="text-xs text-muted-foreground/60">Alternatives:</span>
          {rec.alternatives.map((a) => (
            <Badge key={a} variant="outline" className="text-xs text-muted-foreground border-border/50">
              {a}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Confidence color helper ──────────────────────────────────────────────────

function confidenceColor(n: number) {
  if (n >= 75) return "text-green-400";
  if (n >= 50) return "text-yellow-400";
  return "text-red-400";
}

function confidenceLabel(n: number) {
  if (n >= 75) return "High confidence — Atlas has enough information to produce a reliable plan.";
  if (n >= 50) return "Moderate confidence — some fields could not be detected; review UNKNOWN values.";
  return "Low confidence — many fields are undetected. Add more project files or complete the readiness questionnaire.";
}

// ─── Main component ───────────────────────────────────────────────────────────

interface Props {
  projectId: string;
}

export function StructuredPlanView({ projectId }: Props) {
  const { data: plan, isLoading, error } = useStructuredPlan(projectId);
  const refresh = useRefreshStructuredPlan(projectId);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <RefreshCw className="w-4 h-4 animate-spin" />
          Generating deployment plan…
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-400/20 bg-red-400/5 p-6 text-center">
        <p className="text-sm text-red-400 mb-3">
          {error instanceof Error ? error.message : "Failed to generate deployment plan"}
        </p>
        <Button size="sm" variant="outline" onClick={refresh}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Retry
        </Button>
      </div>
    );
  }

  if (!plan) return null;

  return <PlanContent plan={plan} onRefresh={refresh} />;
}

// ─── Plan content (separated to keep JSX readable) ───────────────────────────

function PlanContent({
  plan,
  onRefresh,
}: {
  plan: StructuredDeploymentPlan;
  onRefresh: () => void;
}) {
  const { frontend, backend, database, environment, deploymentSequence, providerRecommendations, confidence, summary } = plan;

  // ── Lifted answer state — shared by SmartQuestionsPanel and DeploymentPayloadPanel ──
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const handleAnswerChange = (id: string, value: string) =>
    setAnswers((prev) => ({ ...prev, [id]: value }));

  // Fetch questions here so payload can be computed without a second network call
  const { data: questions = [] } = useSmartQuestions(plan.projectId);

  // Recompute only when plan, questions, or answers change
  const payload = useMemo(
    () => generateDeploymentPayload(plan, questions, answers),
    [plan, questions, answers],
  );

  const answeredCount = useMemo(
    () => Object.values(answers).filter((v) => v.trim() !== "").length,
    [answers],
  );

  return (
    <div className="space-y-4">
      {/* ── Header row ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Rocket className="w-4 h-4 text-primary" />
            Structured Deployment Plan
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Generated {new Date(plan.generatedAt).toLocaleString()} · Read-only · <span className="font-mono">{plan.id.slice(0, 8)}</span>
          </p>
        </div>
        <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={onRefresh}>
          <RefreshCw className="w-3 h-3" /> Refresh
        </Button>
      </div>

      {/* ── What's missing ───────────────────────────────────────────────────── */}
      <MissingFieldsCard missingFields={plan.missingFields ?? []} confidence={confidence} />

      {/* ── Summary + Confidence ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Summary */}
        <SectionCard icon={Layers} title="Summary">
          <Field label="Project Type">
            <Badge variant="outline" className="text-xs font-mono">{summary.projectType}</Badge>
          </Field>
          <Field label="Frontend">{summary.frontend}</Field>
          <Field label="Backend">{summary.backend}</Field>
          <Field label="Database">{summary.database}</Field>
          <Field label="Package Manager">
            <Val v={summary.packageManager} />
          </Field>
          <Separator className="my-3" />
          <p className="text-xs text-muted-foreground mb-2 uppercase tracking-wider font-mono">Deployment Targets</p>
          <div className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-xs text-muted-foreground">Frontend</span>
              <Badge variant="outline" className="text-blue-400 border-blue-400/30 text-xs">{summary.deploymentTargets.frontend}</Badge>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-xs text-muted-foreground">Backend</span>
              <Badge variant="outline" className="text-green-400 border-green-400/30 text-xs">{summary.deploymentTargets.backend}</Badge>
            </div>
            {summary.deploymentTargets.database && (
              <div className="flex justify-between text-sm">
                <span className="text-xs text-muted-foreground">Database</span>
                <Badge variant="outline" className="text-purple-400 border-purple-400/30 text-xs">{summary.deploymentTargets.database}</Badge>
              </div>
            )}
          </div>
        </SectionCard>

        {/* Confidence */}
        <SectionCard icon={BarChart3} title="Confidence">
          <div className="flex items-end gap-3 mb-3">
            <span className={`text-4xl font-bold font-mono ${confidenceColor(confidence)}`}>
              {confidence}%
            </span>
            <Badge
              variant="outline"
              className={`mb-1 text-xs ${
                confidence >= 75
                  ? "text-green-400 border-green-400/30"
                  : confidence >= 50
                  ? "text-yellow-400 border-yellow-400/30"
                  : "text-red-400 border-red-400/30"
              }`}
            >
              {confidence >= 75 ? "HIGH" : confidence >= 50 ? "MODERATE" : "LOW"}
            </Badge>
          </div>
          <Progress
            value={confidence}
            className="h-2 mb-3"
          />
          <p className="text-xs text-muted-foreground leading-relaxed">{confidenceLabel(confidence)}</p>
        </SectionCard>
      </div>

      {/* ── Project ──────────────────────────────────────────────────────────── */}
      <SectionCard icon={Layers} title="Project">
        <Field label="Name"><span className="font-medium">{plan.project.name}</span></Field>
        <Field label="Type"><Badge variant="outline" className="text-xs font-mono">{plan.project.type}</Badge></Field>
        <Field label="Package Manager"><Val v={plan.project.packageManager} /></Field>
      </SectionCard>

      {/* ── Frontend + Backend ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SectionCard icon={Globe} title="Frontend">
          <Field label="Framework"><Val v={frontend.framework} /></Field>
          <Field label="Build Command"><Val v={frontend.buildCommand} /></Field>
          <Field label="Output Directory"><Val v={frontend.outputDirectory} /></Field>
          <Field label="Package Manager"><Val v={frontend.packageManager} /></Field>
          <ProviderChip rec={providerRecommendations.frontend} />
        </SectionCard>

        <SectionCard icon={Server} title="Backend">
          <Field label="Runtime"><Val v={backend.runtime} /></Field>
          <Field label="Framework"><Val v={backend.framework} /></Field>
          <Field label="Start Command"><Val v={backend.startCommand} /></Field>
          <Field label="Port"><Val v={backend.port} /></Field>
          <ProviderChip rec={providerRecommendations.backend} />
        </SectionCard>
      </div>

      {/* ── Database ─────────────────────────────────────────────────────────── */}
      <SectionCard icon={Database} title="Database">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Provider</p>
            <p className="text-sm"><Val v={database.provider} /></p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1">ORM</p>
            <p className="text-sm"><Val v={database.orm} /></p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1">Migration Tool</p>
            <p className="text-sm"><Val v={database.migrationTool} /></p>
          </div>
        </div>
        {providerRecommendations.database && (
          <ProviderChip rec={providerRecommendations.database} />
        )}
        {!providerRecommendations.database && (
          <p className="text-xs text-muted-foreground/50 mt-3 italic">No database provider recommended — no database detected.</p>
        )}
      </SectionCard>

      {/* ── Environment ──────────────────────────────────────────────────────── */}
      <SectionCard icon={KeyRound} title="Environment Variables">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Detected */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Detected</p>
              <Badge variant="outline" className="text-xs text-green-400 border-green-400/30">
                {environment.detected.length}
              </Badge>
            </div>
            {environment.detected.length > 0 ? (
              <div className="space-y-1">
                {environment.detected.map((v) => (
                  <div key={v} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400 shrink-0" />
                    <code className="text-xs font-mono">{v}</code>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground/50 italic">None detected</p>
            )}
          </div>

          {/* Missing */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Missing</p>
              <Badge
                variant="outline"
                className={`text-xs ${
                  environment.missing.length > 0
                    ? "text-orange-400 border-orange-400/30"
                    : "text-green-400 border-green-400/30"
                }`}
              >
                {environment.missing.length}
              </Badge>
            </div>
            {environment.missing.length > 0 ? (
              <div className="space-y-1">
                {environment.missing.map((v) => (
                  <div key={v} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                    <code className="text-xs font-mono">{v}</code>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground/50 italic">None missing</p>
            )}
          </div>
        </div>
      </SectionCard>

      {/* ── Deployment Sequence ──────────────────────────────────────────────── */}
      <SectionCard icon={ListOrdered} title="Deployment Sequence">
        {deploymentSequence.length === 0 ? (
          <p className="text-xs text-muted-foreground/50 italic">No steps generated.</p>
        ) : (
          <ol className="space-y-2">
            {deploymentSequence.map((step) => (
              <li key={step.order} className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-bold font-mono flex items-center justify-center shrink-0">
                  {step.order}
                </span>
                <span className="text-sm">{step.title}</span>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      {/* ── Smart Questions ───────────────────────────────────────────────────── */}
      <SmartQuestionsPanel
        projectId={plan.projectId}
        answers={answers}
        onAnswerChange={handleAnswerChange}
      />

      {/* ── Deployment Payload ───────────────────────────────────────────────── */}
      <DeploymentPayloadPanel
        payload={payload}
        totalQuestions={questions.length}
        answeredQuestions={answeredCount}
      />
    </div>
  );
}
