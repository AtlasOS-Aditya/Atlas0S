import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { DeploymentPlan, DeploymentPlanHistoryItem } from "@/types/deployment-plan";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ─── Fetch helpers ────────────────────────────────────────────────────────────

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as any).error ?? `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ─── Keys ─────────────────────────────────────────────────────────────────────

const planKeys = {
  latest: (projectId: string) => ["deployment-plan", "latest", projectId] as const,
  history: (projectId: string) => ["deployment-plan", "history", projectId] as const,
  byId: (planId: string) => ["deployment-plan", "id", planId] as const,
};

// ─── Hooks ────────────────────────────────────────────────────────────────────

export function useLatestPlan(projectId: string | null) {
  return useQuery({
    queryKey: planKeys.latest(projectId ?? ""),
    enabled: !!projectId,
    queryFn: async () => {
      const res = await fetchJson<{ success: boolean; data: DeploymentPlan | null }>(
        `${BASE}/api/v1/projects/${projectId}/deployment-plan`
      );
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function usePlanHistory(projectId: string | null) {
  return useQuery({
    queryKey: planKeys.history(projectId ?? ""),
    enabled: !!projectId,
    queryFn: async () => {
      const res = await fetchJson<{ success: boolean; data: { history: DeploymentPlanHistoryItem[]; plans: DeploymentPlan[] } }>(
        `${BASE}/api/v1/projects/${projectId}/deployment-plan/history`
      );
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useGeneratePlan(projectId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetchJson<{ success: boolean; data: DeploymentPlan }>(
        `${BASE}/api/v1/projects/${projectId}/deployment-plan/generate`,
        { method: "POST" }
      );
      return res.data;
    },
    onSuccess: (plan) => {
      if (!projectId) return;
      qc.setQueryData(planKeys.latest(projectId), plan);
      qc.invalidateQueries({ queryKey: planKeys.history(projectId) });
      qc.invalidateQueries({ queryKey: planKeys.byId(plan.id) });
    },
  });
}

export function useExportPlan() {
  return useMutation({
    mutationFn: async ({ planId, projectId, format }: { planId: string; projectId: string; format: "json" | "markdown" }) => {
      const url = `${BASE}/api/v1/projects/${projectId}/deployment-plan/${planId}/export?format=${format}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const filename =
        res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ??
        `deployment-plan.${format === "json" ? "json" : "md"}`;
      return { blob, filename };
    },
    onSuccess: ({ blob, filename }) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    },
  });
}
