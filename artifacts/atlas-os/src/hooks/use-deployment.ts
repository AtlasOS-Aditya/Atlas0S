import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  DeploymentReadinessResult,
  ReadinessReport,
  ReadinessQuestion,
  DeploymentSummary,
} from "@/types/deployment";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as any)?.error?.message ?? `API error ${res.status}`);
  }
  const json = await res.json();
  return json.data as T;
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export function useReadiness(projectId: string | null) {
  return useQuery<DeploymentReadinessResult>({
    queryKey: ["readiness", projectId],
    queryFn:  () => apiFetch(`/api/v1/projects/${projectId}/readiness`),
    enabled:  !!projectId,
    staleTime: 30_000,
  });
}

export function useChecklist(projectId: string | null) {
  return useQuery<ReadinessReport["checklist"]>({
    queryKey: ["readiness-checklist", projectId],
    queryFn:  () => apiFetch(`/api/v1/projects/${projectId}/readiness/checklist`),
    enabled:  !!projectId,
    staleTime: 30_000,
  });
}

export function useDeploymentQuestions(projectId: string | null) {
  return useQuery<ReadinessQuestion[]>({
    queryKey: ["deployment-questions", projectId],
    queryFn:  () => apiFetch(`/api/v1/projects/${projectId}/questions`),
    enabled:  !!projectId,
    staleTime: 30_000,
  });
}

export function useDeploymentSummary(projectId: string | null) {
  return useQuery<DeploymentSummary>({
    queryKey: ["deployment-summary", projectId],
    queryFn:  () => apiFetch(`/api/v1/projects/${projectId}/deployment-summary`),
    enabled:  !!projectId,
    staleTime: 30_000,
  });
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export function useAnswerQuestion(projectId: string) {
  const qc = useQueryClient();
  return useMutation<DeploymentReadinessResult, Error, { questionId: string; answer: string }>({
    mutationFn: ({ questionId, answer }) =>
      apiFetch(`/api/v1/projects/${projectId}/questions/${questionId}/answer`, {
        method: "POST",
        body:   JSON.stringify({ answer }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["readiness",            projectId] });
      qc.invalidateQueries({ queryKey: ["readiness-checklist",  projectId] });
      qc.invalidateQueries({ queryKey: ["deployment-questions", projectId] });
      qc.invalidateQueries({ queryKey: ["deployment-summary",   projectId] });
    },
  });
}

export function useReanalyze(projectId: string) {
  const qc = useQueryClient();
  return useMutation<DeploymentReadinessResult, Error, void>({
    mutationFn: () =>
      apiFetch(`/api/v1/projects/${projectId}/readiness`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["readiness",            projectId] });
      qc.invalidateQueries({ queryKey: ["readiness-checklist",  projectId] });
      qc.invalidateQueries({ queryKey: ["deployment-questions", projectId] });
      qc.invalidateQueries({ queryKey: ["deployment-summary",   projectId] });
    },
  });
}
