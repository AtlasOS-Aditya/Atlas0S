import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  WorkflowDefinition,
  WorkflowRun,
  WorkflowHistoryEntry,
  ControlAction,
  StartRunRequest,
} from "@/types/workflow";

const API = "/api/v1";

async function fetchJSON<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message ?? `Request failed: ${res.status}`);
  }
  return json.data as T;
}

// ── Definitions ──────────────────────────────────────────────────────────────

export function useWorkflowDefinitions() {
  return useQuery<WorkflowDefinition[]>({
    queryKey: ["workflow-definitions"],
    queryFn: () => fetchJSON(`${API}/workflow-definitions`),
    staleTime: 60_000,
  });
}

export function useWorkflowDefinition(id: string) {
  return useQuery<WorkflowDefinition>({
    queryKey: ["workflow-definitions", id],
    queryFn: () => fetchJSON(`${API}/workflow-definitions/${id}`),
    enabled: !!id,
    staleTime: 60_000,
  });
}

// ── Runs (global) ────────────────────────────────────────────────────────────

export function useWorkflowRuns(options?: { refetchInterval?: number }) {
  return useQuery<WorkflowRun[]>({
    queryKey: ["workflow-runs"],
    queryFn: () => fetchJSON(`${API}/workflow-runs?limit=50`),
    refetchInterval: options?.refetchInterval,
    staleTime: 5_000,
  });
}

export function useWorkflowRun(runId: string, options?: { refetchInterval?: number }) {
  return useQuery<WorkflowRun>({
    queryKey: ["workflow-runs", runId],
    queryFn: () => fetchJSON(`${API}/workflow-runs/${runId}`),
    enabled: !!runId,
    refetchInterval: options?.refetchInterval,
  });
}

export function useWorkflowHistory(runId: string) {
  return useQuery<WorkflowHistoryEntry[]>({
    queryKey: ["workflow-runs", runId, "history"],
    queryFn: () => fetchJSON(`${API}/workflow-runs/${runId}/history`),
    enabled: !!runId,
  });
}

// ── Project-scoped runs ───────────────────────────────────────────────────────

export function useProjectWorkflowRuns(projectId: string) {
  return useQuery<WorkflowRun[]>({
    queryKey: ["projects", projectId, "workflow-runs"],
    queryFn: () => fetchJSON(`${API}/projects/${projectId}/workflow-runs?limit=20`),
    enabled: !!projectId,
    staleTime: 5_000,
  });
}

// ── Mutations ─────────────────────────────────────────────────────────────────

export function useStartWorkflowRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: StartRunRequest) =>
      fetchJSON<WorkflowRun>(`${API}/workflow-runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflow-runs"] });
    },
  });
}

export function useStartProjectWorkflowRun(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: Omit<StartRunRequest, "projectId">) =>
      fetchJSON<WorkflowRun>(`${API}/projects/${projectId}/workflow-runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", projectId, "workflow-runs"] });
      qc.invalidateQueries({ queryKey: ["workflow-runs"] });
    },
  });
}

export function useControlWorkflowRun(runId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      action,
      variables,
    }: {
      action: ControlAction | "provide-input";
      variables?: Record<string, unknown>;
    }) =>
      fetchJSON<WorkflowRun>(`${API}/workflow-runs/${runId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, variables }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflow-runs", runId] });
      qc.invalidateQueries({ queryKey: ["workflow-runs"] });
    },
  });
}
