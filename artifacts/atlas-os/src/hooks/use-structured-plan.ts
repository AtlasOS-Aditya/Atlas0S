import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { StructuredDeploymentPlan } from "@/types/deployment-plan";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = (body as any)?.error?.message ?? (body as any)?.error ?? `Request failed: ${res.status}`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return res.json() as Promise<T>;
}

const structuredPlanKeys = {
  plan: (projectId: string) => ["structured-plan", projectId] as const,
};

/** Auto-generates (or returns cached) the M-012A.1 StructuredDeploymentPlan for a project. */
export function useStructuredPlan(projectId: string | null) {
  return useQuery({
    queryKey: structuredPlanKeys.plan(projectId ?? ""),
    enabled: !!projectId,
    queryFn: async () => {
      const res = await fetchJson<{ success: boolean; data: StructuredDeploymentPlan }>(
        `${BASE}/api/v1/projects/${projectId}/deployment-plan/structured`,
        { method: "POST" }
      );
      return res.data;
    },
    staleTime: 60_000,    // cache for 1 minute — backend is stateless, no need to hit it on every render
    retry: 1,
  });
}

/** Manually invalidate + re-fetch the structured plan for a project. */
export function useRefreshStructuredPlan(projectId: string | null) {
  const qc = useQueryClient();
  return () => {
    if (!projectId) return;
    qc.invalidateQueries({ queryKey: structuredPlanKeys.plan(projectId) });
  };
}
