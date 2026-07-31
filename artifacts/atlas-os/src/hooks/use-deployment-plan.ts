import { useCallback, useRef, useState } from "react";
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

// ─── Refresh Plan (analyze → poll → generate) ─────────────────────────────────

export type RefreshPlanPhase = "idle" | "analyzing" | "building" | "done" | "error";

async function pollIntelligence(
  projectId: string,
  signal: AbortSignal,
  maxMs = 120_000,
  intervalMs = 2_000
): Promise<void> {
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    if (signal.aborted) throw new Error("Cancelled");
    const res = await fetch(`${BASE}/api/v1/projects/${projectId}/intelligence`);
    if (res.ok) {
      const json = (await res.json()) as { success: boolean; data: { status: string } };
      const status = json.data?.status;
      if (status === "completed") return;
      if (status === "failed") throw new Error("Analysis failed");
    }
    await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error("Analysis timed out");
}

export function useRefreshPlan(projectId: string | null) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState<RefreshPlanPhase>("idle");
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!projectId) return;
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;

    setPhase("analyzing");
    try {
      // Step 1 – trigger analysis
      const analyzeRes = await fetch(
        `${BASE}/api/v1/projects/${projectId}/intelligence/analyze`,
        { method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal }
      );
      if (!analyzeRes.ok) {
        const body = await analyzeRes.json().catch(() => ({}));
        throw new Error((body as any).error ?? `Analyze failed: ${analyzeRes.status}`);
      }

      // Step 2 – poll until analysis completes
      await pollIntelligence(projectId, abort.signal);

      // Step 3 – generate plan
      setPhase("building");
      const planRes = await fetch(
        `${BASE}/api/v1/projects/${projectId}/deployment-plan/generate`,
        { method: "POST", signal: abort.signal }
      );
      if (!planRes.ok) {
        const body = await planRes.json().catch(() => ({}));
        throw new Error((body as any).error ?? `Plan generation failed: ${planRes.status}`);
      }
      const planJson = (await planRes.json()) as { success: boolean; data: DeploymentPlan };

      // Step 4 – update cache
      qc.setQueryData(planKeys.latest(projectId), planJson.data);
      qc.invalidateQueries({ queryKey: planKeys.history(projectId) });
      qc.invalidateQueries({ queryKey: ["intelligence", projectId] });

      setPhase("done");
      // Reset to idle after a short moment so the label reverts
      setTimeout(() => setPhase("idle"), 2000);
    } catch (err: unknown) {
      if ((err as any)?.name === "AbortError" || (err as Error)?.message === "Cancelled") {
        setPhase("idle");
      } else {
        setPhase("error");
        setTimeout(() => setPhase("idle"), 3000);
        throw err;
      }
    }
  }, [projectId, qc]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setPhase("idle");
  }, []);

  return { refresh, cancel, phase, isPending: phase === "analyzing" || phase === "building" };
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
