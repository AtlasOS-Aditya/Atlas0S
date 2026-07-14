/**
 * Knowledge Graph hooks — raw fetch, no codegen (matching intelligence pattern).
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { KnowledgeGraph, GraphStatusResponse, ExportFormat } from "@/types/knowledge-graph"

const base = (import.meta.env.BASE_URL as string).replace(/\/$/, "")

function graphUrl(projectId: string, path = "") {
  return `${base}/api/v1/projects/${projectId}/graph${path}`
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

/** Fetch the latest ready knowledge graph. Returns null when none exists. */
export function useKnowledgeGraph(projectId: string) {
  return useQuery<KnowledgeGraph | null>({
    queryKey: ["knowledge-graph", projectId],
    queryFn: async () => {
      const res = await fetch(graphUrl(projectId))
      if (res.status === 404) return null
      if (!res.ok) throw new Error("Failed to fetch knowledge graph")
      const json = await res.json() as { data: KnowledgeGraph }
      return json.data
    },
    staleTime: 30_000,
  })
}

/** Poll the graph build status (building | ready | failed | none) */
export function useGraphStatus(projectId: string, enabled = true) {
  return useQuery<GraphStatusResponse>({
    queryKey: ["knowledge-graph-status", projectId],
    queryFn: async () => {
      const res = await fetch(graphUrl(projectId, "/status"))
      if (!res.ok) throw new Error("Failed to fetch graph status")
      const json = await res.json() as { data: GraphStatusResponse }
      return json.data
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === "building" ? 1500 : false
    },
    enabled,
  })
}

/** Trigger a graph build. Invalidates the graph query on success. */
export function useBuildGraph(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (intelligenceId?: string) => {
      const res = await fetch(graphUrl(projectId, "/build"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intelligenceId }),
      })
      if (!res.ok) {
        const json = await res.json() as { error?: { message?: string } | string }
        const msg = typeof json.error === "string" ? json.error : json.error?.message
        throw new Error(msg ?? "Failed to trigger graph build")
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["knowledge-graph", projectId] })
      queryClient.invalidateQueries({ queryKey: ["knowledge-graph-status", projectId] })
    },
  })
}

/** Download the graph export (triggers browser download) */
export async function downloadGraphExport(projectId: string, format: ExportFormat): Promise<void> {
  const res = await fetch(graphUrl(projectId, `/export?format=${format}`))
  if (!res.ok) throw new Error("Export failed")

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `knowledge-graph-${projectId}.${format === "markdown" ? "md" : format}`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
