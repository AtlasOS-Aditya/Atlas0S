/**
 * React Query hooks for the Project Intelligence API.
 * Uses raw fetch — no codegen required for these new endpoints.
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { IntelligenceRecord } from "@/types/intelligence";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchIntelligence(projectId: string): Promise<IntelligenceRecord | null> {
  const res = await fetch(`${BASE}/api/v1/projects/${projectId}/intelligence`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Intelligence fetch failed: ${res.status}`);
  const json = await res.json() as { success: boolean; data: IntelligenceRecord };
  return json.data;
}

async function triggerAnalysis(projectId: string): Promise<{ analysisId: string }> {
  const res = await fetch(`${BASE}/api/v1/projects/${projectId}/intelligence/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to trigger analysis: ${res.status} ${text}`);
  }
  const json = await res.json() as { success: boolean; data: { analysisId: string } };
  return json.data;
}

export function intelligenceQueryKey(projectId: string) {
  return ["intelligence", projectId];
}

/** Fetch the latest intelligence report for a project */
export function useProjectIntelligence(projectId: string | undefined) {
  return useQuery({
    queryKey: intelligenceQueryKey(projectId ?? ""),
    queryFn: () => fetchIntelligence(projectId!),
    enabled: !!projectId,
    refetchInterval: (query) => {
      // Auto-poll while analysis is pending or running
      const status = query.state.data?.status;
      return status === "pending" || status === "running" ? 2000 : false;
    },
    staleTime: 30_000,
  });
}

/** Trigger a new analysis */
export function useTriggerAnalysis(projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => triggerAnalysis(projectId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: intelligenceQueryKey(projectId ?? "") });
    },
  });
}
