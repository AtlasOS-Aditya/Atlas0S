import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { DeploymentRun, DeploymentLog } from "@/types/deployment-run";
import type { DeploymentPayload } from "@/types/deployment-plan";

const BASE = `${import.meta.env.BASE_URL}api/v1/deployments`.replace(/\/+/g, "/").replace(":/", "://");

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, options);
  const json = await res.json() as { success: boolean; data?: T; error?: { message?: string } | string };
  if (!json.success) {
    const msg = typeof json.error === "string" ? json.error : json.error?.message;
    throw new Error(msg ?? "API error");
  }
  return json.data as T;
}

// ─── List all runs (or by project) ───────────────────────────────────────────

export function useDeploymentRuns(projectId?: string) {
  const url = projectId ? `${BASE}?projectId=${projectId}` : BASE;
  return useQuery<DeploymentRun[]>({
    queryKey: ["deployment-runs", projectId ?? "all"],
    queryFn: () => apiFetch<DeploymentRun[]>(url),
    staleTime: 5_000,
  });
}

// ─── Single run (polls while active) ─────────────────────────────────────────

export function useDeploymentRun(id: string | null, active = false) {
  return useQuery<DeploymentRun>({
    queryKey: ["deployment-run", id],
    queryFn: () => apiFetch<DeploymentRun>(`${BASE}/${id}`),
    enabled: !!id,
    refetchInterval: active ? 2_000 : false,
    staleTime: 0,
  });
}

// ─── Logs (polls while active) ────────────────────────────────────────────────

export function useDeploymentLogs(runId: string | null, active = false) {
  return useQuery<DeploymentLog[]>({
    queryKey: ["deployment-logs", runId],
    queryFn: () => apiFetch<DeploymentLog[]>(`${BASE}/${runId}/logs`),
    enabled: !!runId,
    refetchInterval: active ? 2_000 : false,
    staleTime: 0,
  });
}

// ─── Start ────────────────────────────────────────────────────────────────────

export interface StartDeploymentVariables {
  projectId: string;
  planId?: string | null;
  /** Optional deployment payload — forwarded to the orchestrator as the source of truth for build config. */
  payload?: DeploymentPayload;
  /**
   * Optional step filter. When provided, only the named steps run.
   * Example: ["backend"] — skips Vercel and Neon, runs only Render.
   */
  steps?: Array<"frontend" | "backend" | "database">;
}

export function useStartDeployment() {
  const qc = useQueryClient();
  return useMutation<DeploymentRun, Error, StartDeploymentVariables>({
    mutationFn: (body) =>
      apiFetch<DeploymentRun>(`${BASE}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["deployment-runs"] });
    },
  });
}

// ─── Cancel ───────────────────────────────────────────────────────────────────

export function useCancelDeployment() {
  const qc = useQueryClient();
  return useMutation<DeploymentRun, Error, string>({
    mutationFn: (id) =>
      apiFetch<DeploymentRun>(`${BASE}/${id}/cancel`, { method: "POST" }),
    onSuccess: (run) => {
      void qc.invalidateQueries({ queryKey: ["deployment-run", run.id] });
      void qc.invalidateQueries({ queryKey: ["deployment-runs"] });
    },
  });
}

// ─── Retry ────────────────────────────────────────────────────────────────────

export function useRetryDeployment() {
  const qc = useQueryClient();
  return useMutation<DeploymentRun, Error, string>({
    mutationFn: (id) =>
      apiFetch<DeploymentRun>(`${BASE}/${id}/retry`, { method: "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["deployment-runs"] });
    },
  });
}
