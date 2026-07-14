/**
 * AI Engine hooks — raw fetch, no codegen (matching knowledge-graph pattern).
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { AIContext, AIContextStatus, Decision } from "@/types/ai-engine"

const base = (import.meta.env.BASE_URL as string).replace(/\/$/, "")

function aiEngineUrl(projectId: string, path = "") {
  return `${base}/api/v1/projects/${projectId}/ai-engine${path}`
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

/** Fetch the latest AI context. Returns null when none exists. */
export function useAIContext(projectId: string) {
  return useQuery<AIContext | null>({
    queryKey: ["ai-engine-context", projectId],
    queryFn: async () => {
      const res = await fetch(aiEngineUrl(projectId, "/context"))
      if (res.status === 404) return null
      if (!res.ok) throw new Error("Failed to fetch AI context")
      const json = await res.json() as { data: AIContext }
      return json.data
    },
    staleTime: 30_000,
  })
}

/** Poll the AI context build status */
export function useContextStatus(projectId: string, options?: { enabled?: boolean }) {
  return useQuery<AIContextStatus>({
    queryKey: ["ai-engine-context-status", projectId],
    queryFn: async () => {
      const res = await fetch(aiEngineUrl(projectId, "/context/status"))
      if (!res.ok) throw new Error("Failed to fetch context status")
      const json = await res.json() as { data: AIContextStatus }
      return json.data
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === "building" ? 2000 : false
    },
    enabled: options?.enabled ?? true,
  })
}

/** Trigger a context build. Invalidates relevant queries on success. */
export function useBuildContext(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(aiEngineUrl(projectId, "/context/build"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      if (!res.ok) {
        const json = await res.json() as { error?: { message?: string } | string }
        const msg = typeof json.error === "string" ? json.error : json.error?.message
        throw new Error(msg ?? "Failed to trigger context build")
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-engine-context", projectId] })
      queryClient.invalidateQueries({ queryKey: ["ai-engine-context-status", projectId] })
      queryClient.invalidateQueries({ queryKey: ["ai-engine-decisions", projectId] })
    },
  })
}

/** Trigger decisions analysis. Invalidates decisions query on success. */
export function useAnalyzeDecisions(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(aiEngineUrl(projectId, "/decisions/analyze"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      if (!res.ok) {
        const json = await res.json() as { error?: { message?: string } | string }
        const msg = typeof json.error === "string" ? json.error : json.error?.message
        throw new Error(msg ?? "Failed to analyze decisions")
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-engine-decisions", projectId] })
    },
  })
}

/** Fetch decisions. Returns array of Decision objects (parses .result). */
export function useDecisions(projectId: string) {
  return useQuery<Decision[]>({
    queryKey: ["ai-engine-decisions", projectId],
    queryFn: async () => {
      const res = await fetch(aiEngineUrl(projectId, "/decisions"))
      if (res.status === 404) return []
      if (!res.ok) throw new Error("Failed to fetch decisions")
      const json = await res.json() as { data: Array<{ result?: Decision } | Decision> }
      // Handle both raw DB rows (with .result) and direct Decision objects
      return json.data.map((row) => {
        if ("result" in row && row.result) return row.result
        return row as Decision
      })
    },
    staleTime: 30_000,
  })
}

/** Download context as JSON (triggers browser download) */
export async function downloadContextExport(projectId: string, _format: "json"): Promise<void> {
  const res = await fetch(aiEngineUrl(projectId, "/context"))
  if (!res.ok) throw new Error("Export failed")

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `ai-context-${projectId}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
