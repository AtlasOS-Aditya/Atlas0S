import { useState } from "react"
import { Loader2, AlertTriangle, Brain, RefreshCw, Download, ChevronDown, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Progress } from "@/components/ui/progress"
import { toast } from "sonner"
import { ConfidenceBadge } from "./ConfidenceBadge"
import { DecisionCard } from "./DecisionCard"
import { ContextSummaryCard } from "./ContextSummaryCard"
import {
  useAIContext,
  useContextStatus,
  useBuildContext,
  useAnalyzeDecisions,
  useDecisions,
  downloadContextExport,
} from "@/hooks/use-ai-engine"
import type {
  Decision,
  Recommendation,
  RecommendationPriority,
  ImpactLevel,
  EffortLevel,
} from "@/types/ai-engine"

interface Props {
  projectId: string
}

const PRIORITY_ORDER: Record<RecommendationPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}

const DECISION_ICONS_MAP: Record<string, string> = {
  deployment: "🚀",
  hosting: "🏠",
  database: "🗄️",
  security: "🔒",
  architecture: "🏗️",
  cost: "💰",
  performance: "⚡",
  scalability: "📈",
  monitoring: "📊",
  migration: "🔄",
}

function priorityColor(priority: RecommendationPriority): string {
  switch (priority) {
    case "critical": return "bg-red-500/20 text-red-400 border-red-500/30"
    case "high": return "bg-orange-500/20 text-orange-400 border-orange-500/30"
    case "medium": return "bg-amber-500/20 text-amber-400 border-amber-500/30"
    case "low": return "bg-zinc-500/20 text-zinc-400 border-zinc-500/30"
  }
}

function impactLabel(impact: ImpactLevel): string {
  switch (impact) {
    case "high": return "High Impact"
    case "medium": return "Med Impact"
    case "low": return "Low Impact"
  }
}

function effortLabel(effort: EffortLevel): string {
  switch (effort) {
    case "low": return "Low Effort"
    case "medium": return "Med Effort"
    case "high": return "High Effort"
    case "very_high": return "Very High Effort"
  }
}

function timeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60_000)
  if (diff < 1) return "just now"
  if (diff === 1) return "1 minute ago"
  if (diff < 60) return `${diff} minutes ago`
  const hrs = Math.floor(diff / 60)
  if (hrs === 1) return "1 hour ago"
  if (hrs < 24) return `${hrs} hours ago`
  return `${Math.floor(hrs / 24)} days ago`
}

// ── Explanation accordion sub-component ──────────────────────────────────────

function ExplanationAccordion({ decision }: { decision: Decision }) {
  const [open, setOpen] = useState(false)
  const icon = DECISION_ICONS_MAP[decision.decisionType] ?? "◆"
  const label = decision.decisionType.charAt(0).toUpperCase() + decision.decisionType.slice(1)

  return (
    <div className="rounded border border-border bg-card/40 overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between px-4 py-3 text-sm hover:bg-muted/30 transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0">{icon}</span>
          <span className="font-medium shrink-0">{label}</span>
          <span className="text-xs text-muted-foreground truncate">
            {decision.summary.slice(0, 60)}{decision.summary.length > 60 ? "…" : ""}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-2">
          <ConfidenceBadge score={decision.confidence} size="sm" />
          {open
            ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-border/40">
          <div className="pt-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">WHY</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{decision.explanation.why}</p>
          </div>
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">HOW</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{decision.explanation.how}</p>
          </div>
          {decision.explanation.risks.length > 0 && (
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">RISKS</p>
              <ul className="space-y-1">
                {decision.explanation.risks.map((risk, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <AlertTriangle className="h-3 w-3 text-amber-400 mt-0.5 shrink-0" />
                    {risk}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function DecisionDashboard({ projectId }: Props) {
  const [buildAndAnalyzeTriggered, setBuildAndAnalyzeTriggered] = useState(false)
  const [priorityFilter, setPriorityFilter] = useState<RecommendationPriority | "all">("all")

  const { data: context, isLoading: contextLoading, refetch: refetchContext } = useAIContext(projectId)
  const { data: status, refetch: refetchStatus } = useContextStatus(projectId, {
    enabled: buildAndAnalyzeTriggered || !context,
  })
  const { data: decisions = [], isLoading: decisionsLoading } = useDecisions(projectId)
  const buildMutation = useBuildContext(projectId)
  const analyzeMutation = useAnalyzeDecisions(projectId)

  const isBuilding = status?.status === "building" || buildMutation.isPending || analyzeMutation.isPending
  const isFailed = status?.status === "failed" && !context

  async function handleBuildAndAnalyze() {
    try {
      setBuildAndAnalyzeTriggered(true)
      await buildMutation.mutateAsync()
      refetchStatus()
      await analyzeMutation.mutateAsync()
      void refetchContext()
      toast.success("Analysis complete")
    } catch (err) {
      toast.error((err as Error).message ?? "Build & analyze failed")
    }
  }

  async function handleRebuild() {
    try {
      await buildMutation.mutateAsync()
      toast.success("Rebuilding AI context…")
      refetchStatus()
      await analyzeMutation.mutateAsync()
      void refetchContext()
      toast.success("Re-analysis complete")
    } catch (err) {
      toast.error((err as Error).message ?? "Rebuild failed")
    }
  }

  async function handleExport() {
    try {
      await downloadContextExport(projectId, "json")
      toast.success("Context exported as JSON")
    } catch {
      toast.error("Export failed")
    }
  }

  // ── Building ─────────────────────────────────────────────────────────────────
  if (isBuilding && !context) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
        <Loader2 className="h-10 w-10 text-primary animate-spin" />
        <div>
          <p className="text-sm font-semibold">Building AI Context &amp; Analyzing Decisions</p>
          <p className="text-xs text-muted-foreground mt-1">
            Scanning project structure, detecting patterns, and generating recommendations…
          </p>
        </div>
        <div className="w-48">
          <Progress value={50} className="h-1" />
        </div>
      </div>
    )
  }

  // ── Failed ───────────────────────────────────────────────────────────────────
  if (isFailed) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <div>
          <p className="text-sm font-semibold">Analysis Failed</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            {status?.error ?? "An unexpected error occurred during analysis."}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleBuildAndAnalyze}>
          <RefreshCw className="h-3.5 w-3.5 mr-2" />
          Retry
        </Button>
      </div>
    )
  }

  // ── No analysis yet ──────────────────────────────────────────────────────────
  if (!context && !contextLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-6 text-center">
        <div
          className="h-20 w-20 rounded-full flex items-center justify-center"
          style={{ background: "rgba(249,115,22,0.1)", border: "1px solid rgba(249,115,22,0.3)" }}
        >
          <Brain className="h-9 w-9 text-primary" />
        </div>
        <div className="max-w-sm">
          <p className="text-base font-semibold mb-1">No AI Analysis Yet</p>
          <p className="text-sm text-muted-foreground">
            Build an AI context and analyze your project to get architecture decisions,
            deployment recommendations, security insights, and more across 10 decision domains.
          </p>
        </div>
        <Button
          onClick={handleBuildAndAnalyze}
          disabled={buildMutation.isPending || analyzeMutation.isPending}
          style={{ background: "#F97316" }}
          className="text-white hover:opacity-90"
        >
          {(buildMutation.isPending || analyzeMutation.isPending)
            ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Starting…</>
            : <><Brain className="h-4 w-4 mr-2" />Build &amp; Analyze</>}
        </Button>
      </div>
    )
  }

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (contextLoading || decisionsLoading || !context) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 text-muted-foreground animate-spin" />
      </div>
    )
  }

  // ── Ready ────────────────────────────────────────────────────────────────────
  const allRecommendations: Recommendation[] = decisions.flatMap((d) => d.recommendations)
  const sortedRecs = [...allRecommendations].sort(
    (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
  )
  const filteredRecs = priorityFilter === "all"
    ? sortedRecs
    : sortedRecs.filter((r) => r.priority === priorityFilter)

  const criticalCount = allRecommendations.filter((r) => r.priority === "critical").length
  const highCount = allRecommendations.filter((r) => r.priority === "high").length
  const overallConfidence = decisions.length > 0
    ? decisions.reduce((sum, d) => sum + d.confidence, 0) / decisions.length
    : 0
  const latestDate = decisions.length > 0
    ? decisions.reduce(
        (latest, d) => d.generatedAt > latest ? d.generatedAt : latest,
        decisions[0].generatedAt,
      )
    : null

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
          {latestDate && <span>ANALYZED {timeAgo(latestDate)}</span>}
          <Badge variant="outline" className="text-[10px] font-mono">{decisions.length} decisions</Badge>
          <Badge variant="outline" className="text-[10px] font-mono">{allRecommendations.length} recs</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleExport}>
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Export
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={handleRebuild}
            disabled={isBuilding}
          >
            {isBuilding
              ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
            Rebuild
          </Button>
        </div>
      </div>

      {/* Summary stat cards */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
        <Card className="border-border bg-card/60">
          <CardHeader className="p-3 pb-1">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Overall Confidence
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0">
            <ConfidenceBadge score={overallConfidence} size="md" />
          </CardContent>
        </Card>
        <Card className="border-border bg-card/60">
          <CardHeader className="p-3 pb-1">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Recommendations
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0">
            <span className="text-lg font-bold font-mono">{allRecommendations.length}</span>
          </CardContent>
        </Card>
        <Card className="border-border bg-card/60">
          <CardHeader className="p-3 pb-1">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Critical Issues
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0">
            <span className={`text-lg font-bold font-mono ${criticalCount > 0 ? "text-red-400" : ""}`}>
              {criticalCount}
            </span>
            {highCount > 0 && (
              <span className="text-xs text-orange-400 font-mono ml-1.5">+{highCount} high</span>
            )}
          </CardContent>
        </Card>
        <Card className="border-border bg-card/60">
          <CardHeader className="p-3 pb-1">
            <CardTitle className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Health Score
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0">
            <span className="text-lg font-bold font-mono">{context.health.overallScore}</span>
            <span className="text-xs text-muted-foreground font-mono ml-1">/100</span>
          </CardContent>
        </Card>
      </div>

      {/* Tabbed layout */}
      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full justify-start border-b rounded-none bg-transparent h-auto p-0">
          <TabsTrigger
            value="overview"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-2.5 px-4 text-xs font-mono uppercase tracking-wider"
          >
            Overview
          </TabsTrigger>
          <TabsTrigger
            value="decisions"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-2.5 px-4 text-xs font-mono uppercase tracking-wider"
          >
            Decisions ({decisions.length})
          </TabsTrigger>
          <TabsTrigger
            value="recommendations"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-2.5 px-4 text-xs font-mono uppercase tracking-wider"
          >
            Recommendations ({allRecommendations.length})
          </TabsTrigger>
          <TabsTrigger
            value="explanations"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-2.5 px-4 text-xs font-mono uppercase tracking-wider"
          >
            Explanations
          </TabsTrigger>
        </TabsList>

        <div className="pt-4">
          {/* Overview Tab */}
          <TabsContent value="overview" className="mt-0 outline-none">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="md:col-span-1">
                <ContextSummaryCard context={context} />
              </div>
              <div className="md:col-span-2">
                <Card className="border-border bg-card/60 h-full">
                  <CardHeader className="pb-2 pt-3 px-4">
                    <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                      Top Recommendations
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-3">
                    <ScrollArea className="h-[400px] pr-2">
                      <div className="space-y-2">
                        {sortedRecs.slice(0, 5).length === 0 ? (
                          <p className="text-sm text-muted-foreground text-center py-8">
                            No recommendations yet.
                          </p>
                        ) : sortedRecs.slice(0, 5).map((rec) => (
                          <div key={rec.id} className="rounded bg-muted/30 p-3 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-medium text-sm leading-snug">{rec.title}</p>
                              <span className={`inline-flex items-center rounded border text-[10px] font-mono px-1.5 py-0 shrink-0 ${priorityColor(rec.priority)}`}>
                                {rec.priority}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">{rec.description}</p>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                {impactLabel(rec.impact)}
                              </span>
                              <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                {effortLabel(rec.estimatedEffort)}
                              </span>
                              <span className="text-[10px] font-mono text-muted-foreground/60">
                                {rec.decisionType}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* Decisions Tab */}
          <TabsContent value="decisions" className="mt-0 outline-none">
            {decisions.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                No decisions generated yet. Run analysis to generate decisions.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {decisions.map((decision) => (
                  <DecisionCard key={decision.id} decision={decision} />
                ))}
              </div>
            )}
          </TabsContent>

          {/* Recommendations Tab */}
          <TabsContent value="recommendations" className="mt-0 outline-none">
            <div className="space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground">Filter:</span>
                {(["all", "critical", "high", "medium", "low"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriorityFilter(p)}
                    className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors ${
                      priorityFilter === p
                        ? "border-primary text-primary bg-primary/10"
                        : "border-border text-muted-foreground hover:border-muted-foreground"
                    }`}
                  >
                    {p.toUpperCase()}
                  </button>
                ))}
              </div>
              <ScrollArea className="h-[600px] pr-2">
                <div className="space-y-2">
                  {filteredRecs.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      No recommendations for this filter.
                    </p>
                  ) : filteredRecs.map((rec) => (
                    <div key={rec.id} className="rounded border border-border bg-card/40 p-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-sm leading-snug">{rec.title}</p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`inline-flex items-center rounded border text-[10px] font-mono px-1.5 py-0 ${priorityColor(rec.priority)}`}>
                            {rec.priority}
                          </span>
                          <ConfidenceBadge score={rec.confidenceScore} size="sm" />
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">{rec.description}</p>
                      <p className="text-xs text-muted-foreground/70 italic">{rec.reason}</p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                          {impactLabel(rec.impact)}
                        </span>
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                          {effortLabel(rec.estimatedEffort)}
                        </span>
                        <Separator orientation="vertical" className="h-3" />
                        <span className="text-[10px] font-mono text-[#F97316]">{rec.decisionType}</span>
                        {rec.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] font-mono text-muted-foreground/60 bg-muted/50 px-1.5 py-0.5 rounded border border-border/30"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </TabsContent>

          {/* Explanations Tab */}
          <TabsContent value="explanations" className="mt-0 outline-none">
            <ScrollArea className="h-[700px] pr-2">
              <div className="space-y-3">
                {decisions.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">No explanations yet.</p>
                ) : decisions.map((decision) => (
                  <ExplanationAccordion key={decision.id} decision={decision} />
                ))}
              </div>
            </ScrollArea>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
