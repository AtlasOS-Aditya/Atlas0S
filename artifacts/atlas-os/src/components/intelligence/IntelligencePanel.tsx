import { Loader2, Zap, AlertTriangle, RefreshCw, CheckCircle2, XCircle, Github } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useProjectIntelligence, useTriggerAnalysis, useGitHubSource } from "@/hooks/use-intelligence"
import type {
  IntelligenceReport, Issue, Recommendation, DetectedItem,
  HealthResult, HealthGrade, IssueSeverity, ScanResult, DependencyResult,
  EnvironmentResult
} from "@/types/intelligence"
import { formatBytes } from "@/lib/utils"
import { toast } from "sonner"

// ─── Helpers ──────────────────────────────────────────────────────────────────

function gradeColor(grade: HealthGrade): string {
  return grade === "A" ? "text-green-400" :
         grade === "B" ? "text-emerald-400" :
         grade === "C" ? "text-yellow-400" :
         grade === "D" ? "text-orange-400" :
                         "text-red-400"
}

function scoreColor(n: number): string {
  return n >= 80 ? "bg-green-500" :
         n >= 60 ? "bg-emerald-500" :
         n >= 40 ? "bg-yellow-500" :
         n >= 20 ? "bg-orange-500" : "bg-red-500"
}

function severityIcon(s: IssueSeverity) {
  if (s === "critical") return <XCircle className="w-4 h-4 text-red-400 shrink-0" />
  if (s === "warning")  return <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" />
  return <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
}

function confidenceBadge(c: string) {
  const cls = c === "high"   ? "bg-green-500/15 text-green-400 border-green-500/20" :
              c === "medium" ? "bg-yellow-500/15 text-yellow-400 border-yellow-500/20" :
                               "bg-muted text-muted-foreground"
  return <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${cls}`}>{c}</span>
}

function priorityBadge(p: string) {
  const cls = p === "high"   ? "text-red-400" :
              p === "medium" ? "text-yellow-400" : "text-muted-foreground"
  return <span className={`text-xs font-mono uppercase ${cls}`}>{p}</span>
}

// ─── Score Dimension Row ──────────────────────────────────────────────────────

function ScoreDimension({ label, score }: { label: string; score: number }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground font-mono">{label}</span>
        <span className="font-mono text-foreground">{score}</span>
      </div>
      <Progress value={score} className="h-1.5" indicatorClassName={scoreColor(score)} />
    </div>
  )
}

// ─── Health Card ──────────────────────────────────────────────────────────────

function HealthCard({ health }: { health: HealthResult }) {
  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Health Score</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2 space-y-4">
        <div className="flex items-center gap-6">
          <div className="text-center">
            <div className={`text-5xl font-bold font-mono ${gradeColor(health.grade)}`}>{health.grade}</div>
            <div className="text-xs text-muted-foreground mt-1 font-mono">{health.overallScore}/100</div>
          </div>
          <div className="flex-1 space-y-2">
            <ScoreDimension label="ARCHITECTURE"  score={health.architectureScore} />
            <ScoreDimension label="CODE STRUCTURE" score={health.codeStructureScore} />
            <ScoreDimension label="DEPENDENCIES"  score={health.dependencyScore} />
            <ScoreDimension label="SECURITY"       score={health.securityScore} />
            <ScoreDimension label="DEPLOY READY"  score={health.deploymentReadiness} />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Stack Card ───────────────────────────────────────────────────────────────

function DetectedRow({ items, label }: { items: DetectedItem[]; label: string }) {
  if (items.length === 0) return null
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(item => (
          <div key={item.name} className="flex items-center gap-1.5">
            <Badge variant="outline" className="font-mono text-xs">{item.name}</Badge>
            {confidenceBadge(item.confidence)}
          </div>
        ))}
      </div>
    </div>
  )
}

function StackCard({ report }: { report: IntelligenceReport }) {
  const { stack } = report
  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Technology Stack</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2 space-y-3">
        <DetectedRow items={stack.frameworks}  label="Frameworks" />
        <DetectedRow items={stack.databases}   label="Databases" />
        <DetectedRow items={stack.orms}        label="ORM / Query" />
        <DetectedRow items={stack.auth}        label="Authentication" />
        <DetectedRow items={stack.storage}     label="Storage" />
        <DetectedRow items={stack.aiProviders} label="AI Providers" />

        {/* Languages */}
        {stack.languages.length > 0 && (
          <div className="space-y-1 pt-1">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Languages</p>
            <div className="space-y-1.5">
              {stack.languages.map(lang => (
                <div key={lang.name} className="flex items-center gap-2">
                  <span className="text-xs font-mono w-20">{lang.name}</span>
                  <Progress value={lang.percentage} className="h-1.5 flex-1" />
                  <span className="text-xs font-mono text-muted-foreground w-10 text-right">{lang.percentage}%</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Package manager + node version */}
        <div className="flex gap-4 pt-1 flex-wrap">
          {stack.packageManager && (
            <div>
              <p className="text-[10px] font-mono text-muted-foreground uppercase">Package Manager</p>
              <Badge variant="outline" className="font-mono text-xs mt-1">{stack.packageManager.name}</Badge>
            </div>
          )}
          {report.build.nodeVersion && (
            <div>
              <p className="text-[10px] font-mono text-muted-foreground uppercase">Node Version</p>
              <Badge variant="outline" className="font-mono text-xs mt-1">{report.build.nodeVersion}</Badge>
            </div>
          )}
          {report.build.buildCommand && (
            <div>
              <p className="text-[10px] font-mono text-muted-foreground uppercase">Build</p>
              <code className="text-xs font-mono bg-muted px-2 py-0.5 rounded mt-1 block">{report.build.buildCommand}</code>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Scan Card ────────────────────────────────────────────────────────────────

function ScanCard({ scan, report }: { scan: ScanResult; report: IntelligenceReport }) {
  const topExts = Object.entries(scan.fileTypeBreakdown)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)

  const ptLabel = (t: string): string =>
    t === "web-app" ? "Web App" : t === "api" ? "API Server" : t === "fullstack" ? "Full Stack" :
    t === "monorepo" ? "Monorepo" : t === "library" ? "Library" : t === "mobile" ? "Mobile App" :
    t === "cli" ? "CLI Tool" : "Unknown"

  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Project Summary</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] font-mono text-muted-foreground">PROJECT TYPE</p>
            <Badge variant="secondary" className="mt-1 font-mono">{ptLabel(report.projectType)}</Badge>
          </div>
          {report.monorepo.isMonorepo && (
            <div>
              <p className="text-[10px] font-mono text-muted-foreground">MONOREPO TOOL</p>
              <Badge variant="outline" className="mt-1 font-mono">{report.monorepo.tool}</Badge>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { label: "Files", value: scan.fileCount },
            { label: "Folders", value: scan.folderCount },
            { label: "Size", value: formatBytes(scan.totalSizeBytes) },
          ].map(({ label, value }) => (
            <div key={label} className="bg-muted/40 rounded p-2">
              <p className="text-lg font-mono font-bold">{value}</p>
              <p className="text-[10px] font-mono text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
        {topExts.length > 0 && (
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1.5">File Types</p>
            <div className="flex flex-wrap gap-1.5">
              {topExts.map(([ext, count]) => (
                <span key={ext} className="text-xs font-mono bg-muted px-2 py-0.5 rounded">
                  {ext} <span className="text-muted-foreground">×{count}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {scan.lockFiles.length > 0 && (
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Lock Files</p>
            <div className="flex flex-wrap gap-1.5">
              {scan.lockFiles.map(f => <span key={f} className="text-xs font-mono text-green-400">{f.split("/").pop()}</span>)}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Dependencies Card ────────────────────────────────────────────────────────

function DepsCard({ deps }: { deps: DependencyResult }) {
  const prodTop = deps.production.slice(0, 10)
  const devTop  = deps.development.slice(0, 10)
  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Dependencies</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2 space-y-3">
        <div className="flex gap-4">
          <div className="bg-muted/40 rounded p-2 text-center flex-1">
            <p className="text-xl font-mono font-bold">{deps.production.length}</p>
            <p className="text-[10px] font-mono text-muted-foreground">Production</p>
          </div>
          <div className="bg-muted/40 rounded p-2 text-center flex-1">
            <p className="text-xl font-mono font-bold">{deps.development.length}</p>
            <p className="text-[10px] font-mono text-muted-foreground">Dev</p>
          </div>
          <div className="bg-muted/40 rounded p-2 text-center flex-1">
            <p className={`text-xl font-mono font-bold ${deps.hasLockFile ? "text-green-400" : "text-red-400"}`}>
              {deps.hasLockFile ? "✓" : "✗"}
            </p>
            <p className="text-[10px] font-mono text-muted-foreground">Lockfile</p>
          </div>
        </div>
        {prodTop.length > 0 && (
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1.5">Top Production</p>
            <div className="space-y-1">
              {prodTop.map(d => (
                <div key={d.name} className="flex justify-between text-xs font-mono">
                  <span>{d.name}</span>
                  <span className="text-muted-foreground">{d.version}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {devTop.length > 0 && (
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1.5">Top Dev</p>
            <div className="space-y-1">
              {devTop.map(d => (
                <div key={d.name} className="flex justify-between text-xs font-mono text-muted-foreground">
                  <span>{d.name}</span>
                  <span>{d.version}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Environment Card ─────────────────────────────────────────────────────────

function EnvCard({ env }: { env: EnvironmentResult }) {
  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Environment Variables</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2 space-y-3">
        <div className="flex gap-3 flex-wrap">
          <div className={`flex items-center gap-1.5 text-xs font-mono ${env.hasEnvExample ? "text-green-400" : "text-yellow-400"}`}>
            {env.hasEnvExample ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            .env.example {env.hasEnvExample ? "present" : "missing"}
          </div>
          {env.hasEnvCommitted && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-red-400">
              <XCircle className="w-3.5 h-3.5" /> .env committed — security risk!
            </div>
          )}
        </div>
        {env.required.length > 0 && (
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1.5">Required Variables ({env.required.length})</p>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
              {env.required.map(k => (
                <code key={k} className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded">{k}</code>
              ))}
            </div>
          </div>
        )}
        {env.envExampleContent && (
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1.5">Generated .env.example</p>
            <pre className="text-xs font-mono bg-muted/50 rounded p-3 overflow-auto max-h-28 text-muted-foreground">
              {env.envExampleContent}
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Issues & Recommendations ─────────────────────────────────────────────────

function IssuesCard({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Issues</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2">
        <div className="flex items-center gap-2 text-green-400 text-sm">
          <CheckCircle2 className="w-4 h-4" /> No issues detected
        </div>
      </CardContent>
    </Card>
  )

  const sorted = [...issues].sort((a, b) => {
    const order = { critical: 0, warning: 1, info: 2 }
    return order[a.severity] - order[b.severity]
  })

  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
          Issues <span className="ml-2 text-foreground">{issues.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2 space-y-3">
        {sorted.map((issue, i) => (
          <div key={i} className="flex gap-3">
            {severityIcon(issue.severity)}
            <div>
              <p className="text-sm font-medium">{issue.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{issue.description}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function RecommendationsCard({ recs }: { recs: Recommendation[] }) {
  if (recs.length === 0) return null
  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
          Recommendations <span className="ml-2 text-foreground">{recs.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-2 space-y-3">
        {recs.map((rec, i) => (
          <div key={i} className="flex gap-3 border-b border-border/50 pb-3 last:border-0 last:pb-0">
            <div className="w-16 shrink-0 pt-0.5">{priorityBadge(rec.priority)}</div>
            <div>
              <p className="text-sm font-medium">{rec.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{rec.description}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ─── Main panel ───────────────────────────────────────────────────────────────

export interface IntelligencePanelProps {
  projectId: string
}

// ─── GitHub Source Badge ──────────────────────────────────────────────────────

function GitHubSourceBadge({
  projectId,
  onRefresh,
  isPending,
}: {
  projectId: string
  onRefresh: () => void
  isPending: boolean
}) {
  const { data: gh } = useGitHubSource(projectId)

  if (!gh?.linked) return null

  const lastSynced = gh.lastSyncedAt
    ? new Date(gh.lastSyncedAt).toLocaleString()
    : "Never"

  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border/60 bg-muted/40 text-xs font-mono">
      <Github className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
      <span className="text-foreground font-medium">{gh.owner}/{gh.name}</span>
      <span className="text-muted-foreground">·</span>
      <span className="text-muted-foreground">{gh.branch}</span>
      <span className="text-muted-foreground">·</span>
      <span className="text-muted-foreground">synced {lastSynced}</span>
      {gh.lastKnownSha && (
        <>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground/60">{gh.lastKnownSha.slice(0, 7)}</span>
        </>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="h-5 px-1.5 ml-1 text-[10px] font-mono"
        onClick={onRefresh}
        disabled={isPending}
      >
        {isPending
          ? <Loader2 className="w-2.5 h-2.5 animate-spin" />
          : <RefreshCw className="w-2.5 h-2.5" />}
        <span className="ml-1">Refresh from GitHub</span>
      </Button>
    </div>
  )
}

export function IntelligencePanel({ projectId }: IntelligencePanelProps) {
  const { data: record, isLoading, error } = useProjectIntelligence(projectId)
  const trigger = useTriggerAnalysis(projectId)

  const handleAnalyze = () => {
    trigger.mutate(undefined, {
      onSuccess: () => toast.success("Analysis started — results will appear shortly"),
      onError: (e) => toast.error(`Analysis failed: ${e.message}`),
    })
  }

  // ── No record yet ─────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex items-center gap-3 py-8 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="text-sm font-mono">Loading intelligence data…</span>
      </div>
    )
  }

  if (error || !record) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <Zap className="w-10 h-10 text-primary/50" />
        <div>
          <p className="font-semibold">No intelligence report yet</p>
          <p className="text-sm text-muted-foreground mt-1">Run analysis to detect your tech stack, health score, and issues.</p>
        </div>
        <div className="flex flex-col items-center gap-2">
          <Button onClick={handleAnalyze} disabled={trigger.isPending}>
            {trigger.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
            Run Analysis
          </Button>
          <GitHubSourceBadge projectId={projectId} onRefresh={handleAnalyze} isPending={trigger.isPending} />
        </div>
      </div>
    )
  }

  // ── Analysis running ─────────────────────────────────────────────────────

  if (record.status === "pending" || record.status === "running") {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
        <div>
          <p className="font-semibold font-mono">Analysis in progress…</p>
          <p className="text-sm text-muted-foreground mt-1 font-mono uppercase tracking-wider">
            {record.status === "pending" ? "Queued" : "Scanning project"}
          </p>
        </div>
        <p className="text-xs text-muted-foreground font-mono">Results will load automatically</p>
      </div>
    )
  }

  // ── Analysis failed ──────────────────────────────────────────────────────

  if (record.status === "failed") {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <XCircle className="w-10 h-10 text-red-400" />
        <div>
          <p className="font-semibold">Analysis failed</p>
          {record.error && <p className="text-xs text-muted-foreground font-mono mt-1">{record.error}</p>}
        </div>
        <div className="flex flex-col items-center gap-2">
          <Button variant="outline" onClick={handleAnalyze} disabled={trigger.isPending}>
            <RefreshCw className="w-4 h-4 mr-2" /> Retry Analysis
          </Button>
          <GitHubSourceBadge projectId={projectId} onRefresh={handleAnalyze} isPending={trigger.isPending} />
        </div>
      </div>
    )
  }

  // ── Completed — full dashboard ───────────────────────────────────────────

  const report = record.report!

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-xs font-mono text-muted-foreground">
            <span>ANALYZED {new Date(report.analyzedAt).toLocaleString()}</span>
            <span className="ml-2">· {report.analysisDurationMs}ms</span>
          </div>
          <GitHubSourceBadge projectId={projectId} onRefresh={handleAnalyze} isPending={trigger.isPending} />
        </div>
        <Button variant="outline" size="sm" onClick={handleAnalyze} disabled={trigger.isPending}>
          {trigger.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1.5" /> : <RefreshCw className="w-3 h-3 mr-1.5" />}
          Re-analyze
        </Button>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full justify-start border-b rounded-none bg-transparent h-auto p-0 gap-0">
          {(["overview","stack","dependencies","environment","issues"] as const).map(tab => (
            <TabsTrigger
              key={tab}
              value={tab}
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider"
            >
              {tab === "overview"     ? "Overview"     :
               tab === "stack"       ? "Tech Stack"   :
               tab === "dependencies"? "Dependencies" :
               tab === "environment" ? "Environment"  : `Issues (${report.issues.length})`}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="pt-4">
          <TabsContent value="overview" className="mt-0 outline-none space-y-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <HealthCard health={report.health} />
              <ScanCard scan={report.scan} report={report} />
            </div>
            <RecommendationsCard recs={report.recommendations} />
          </TabsContent>

          <TabsContent value="stack" className="mt-0 outline-none">
            <StackCard report={report} />
          </TabsContent>

          <TabsContent value="dependencies" className="mt-0 outline-none">
            <DepsCard deps={report.dependencies} />
          </TabsContent>

          <TabsContent value="environment" className="mt-0 outline-none">
            <EnvCard env={report.environment} />
          </TabsContent>

          <TabsContent value="issues" className="mt-0 outline-none space-y-4">
            <IssuesCard issues={report.issues} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
