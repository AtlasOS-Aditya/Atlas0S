/**
 * KnowledgeGraphPanel — top-level UI for the Knowledge Graph tab.
 *
 * States:
 * - No graph + no build in progress: empty state with "Build Graph" button
 * - Building: animated loading state
 * - Ready: full GraphVisualization + export toolbar
 * - Failed: error state with retry
 */

import { useState } from "react"
import { NetworkIcon, RefreshCw, Download, Loader2, AlertTriangle, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "sonner"
import { GraphVisualization } from "./GraphVisualization"
import {
  useKnowledgeGraph,
  useGraphStatus,
  useBuildGraph,
  downloadGraphExport,
} from "@/hooks/use-knowledge-graph"
import type { ExportFormat } from "@/types/knowledge-graph"

interface Props {
  projectId: string
}

export function KnowledgeGraphPanel({ projectId }: Props) {
  const [buildTriggered, setBuildTriggered] = useState(false)

  const { data: graph, isLoading: graphLoading, refetch: refetchGraph } = useKnowledgeGraph(projectId)
  const { data: status, refetch: refetchStatus } = useGraphStatus(projectId, buildTriggered || !graph)
  const buildMutation = useBuildGraph(projectId)

  const isBuilding = status?.status === "building" || buildMutation.isPending
  const isFailed = status?.status === "failed" && !graph

  async function handleBuild() {
    try {
      setBuildTriggered(true)
      await buildMutation.mutateAsync(undefined)
      // Start polling status
      refetchStatus()
    } catch (err) {
      const msg = (err as Error).message ?? "Failed to start build"
      toast.error(msg)
    }
  }

  async function handleRebuild() {
    try {
      await buildMutation.mutateAsync(undefined)
      toast.success("Rebuilding knowledge graph…")
      refetchStatus()
    } catch (err) {
      toast.error((err as Error).message ?? "Rebuild failed")
    }
  }

  async function handleExport(format: ExportFormat) {
    try {
      await downloadGraphExport(projectId, format)
      toast.success(`Exported as ${format.toUpperCase()}`)
    } catch {
      toast.error("Export failed")
    }
  }

  // ── Building state ──────────────────────────────────────────────────────────
  if (isBuilding && !graph) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
        <Loader2 className="h-10 w-10 text-primary animate-spin" />
        <div>
          <p className="text-sm font-semibold">Building Knowledge Graph</p>
          <p className="text-xs text-muted-foreground mt-1">
            Extracting nodes and relationships from the intelligence report…
          </p>
        </div>
      </div>
    )
  }

  // ── Failed state ────────────────────────────────────────────────────────────
  if (isFailed) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <div>
          <p className="text-sm font-semibold">Graph Build Failed</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            {status?.error ?? "An unexpected error occurred during graph construction."}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleBuild}>
          <RefreshCw className="h-3.5 w-3.5 mr-2" />
          Retry
        </Button>
      </div>
    )
  }

  // ── No graph yet ────────────────────────────────────────────────────────────
  if (!graph && !graphLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-6 text-center">
        <div
          className="h-20 w-20 rounded-full flex items-center justify-center"
          style={{ background: "rgba(249,115,22,0.1)", border: "1px solid rgba(249,115,22,0.3)" }}
        >
          <Share2 className="h-9 w-9 text-primary" />
        </div>
        <div className="max-w-sm">
          <p className="text-base font-semibold mb-1">No Knowledge Graph Yet</p>
          <p className="text-sm text-muted-foreground">
            Build a Knowledge Graph to organise every detected node — languages, frameworks,
            databases, services, and their relationships — into a single queryable structure.
          </p>
        </div>
        <Button onClick={handleBuild} disabled={buildMutation.isPending}>
          {buildMutation.isPending
            ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Starting…</>
            : <><NetworkIcon className="h-4 w-4 mr-2" />Build Knowledge Graph</>}
        </Button>
      </div>
    )
  }

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (graphLoading || !graph) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 text-muted-foreground animate-spin" />
      </div>
    )
  }

  // ── Ready ───────────────────────────────────────────────────────────────────
  const { metadata } = graph
  const builtAt = new Date(metadata.builtAt).toLocaleString()

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3 text-xs text-muted-foreground font-mono">
          <span>
            BUILT {builtAt}
            {metadata.intelligenceId && <span className="text-primary ml-1">· v{graph.version}</span>}
          </span>
          <span className="flex items-center gap-1">
            <Badge variant="outline" className="text-[10px] font-mono">{metadata.nodeCount} nodes</Badge>
            <Badge variant="outline" className="text-[10px] font-mono">{metadata.relationshipCount} rels</Badge>
            <Badge
              variant="outline"
              className="text-[10px] font-mono"
              style={{ borderColor: gradeColor(metadata.healthGrade), color: gradeColor(metadata.healthGrade) }}
            >
              {metadata.healthScore}/100 {metadata.healthGrade}
            </Badge>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Export */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 text-xs">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleExport("json")}>
                JSON
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("yaml")}>
                YAML
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("markdown")}>
                Markdown
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Rebuild */}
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

      {/* Visualization */}
      <div
        className="rounded-lg border border-border overflow-hidden"
        style={{ height: "calc(100vh - 320px)", minHeight: 520 }}
      >
        <GraphVisualization graph={graph} />
      </div>
    </div>
  )
}

function gradeColor(grade: string): string {
  switch (grade) {
    case "A": return "#22C55E"
    case "B": return "#84CC16"
    case "C": return "#F59E0B"
    case "D": return "#F97316"
    default:  return "#EF4444"
  }
}
