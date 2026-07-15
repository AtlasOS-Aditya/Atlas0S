import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SmartQuestion } from "@/types/deployment-plan";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = (body as any)?.error?.message ?? (body as any)?.error ?? `Request failed: ${res.status}`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return res.json() as Promise<T>;
}

const smartQuestionKeys = {
  list: (projectId: string) => ["smart-questions", projectId] as const,
};

/** Fetches derived SmartQuestion[] for a project. Read-only, no DB writes. */
export function useSmartQuestions(projectId: string | null) {
  return useQuery({
    queryKey: smartQuestionKeys.list(projectId ?? ""),
    enabled: !!projectId,
    queryFn: async () => {
      const res = await fetchJson<{ success: boolean; data: SmartQuestion[] }>(
        `${BASE}/api/v1/projects/${projectId}/deployment-plan/smart-questions`
      );
      return res.data;
    },
    staleTime: 60_000,
    retry: 1,
  });
}

/** Manually invalidate + re-fetch smart questions for a project. */
export function useRefreshSmartQuestions(projectId: string | null) {
  const qc = useQueryClient();
  return () => {
    if (!projectId) return;
    qc.invalidateQueries({ queryKey: smartQuestionKeys.list(projectId) });
  };
}
