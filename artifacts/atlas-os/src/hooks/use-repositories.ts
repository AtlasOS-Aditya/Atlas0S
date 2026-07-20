import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Repository,
  GitHubRepo,
  GitHubBranch,
  ProjectSettingsRecord,
} from "@/types/repository";

const BASE = "/api/v1/repositories";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = (await res.json()) as { success: boolean; data?: T; error?: { message?: string } | string };
  if (!json.success) {
    const msg = typeof json.error === "string" ? json.error : json.error?.message;
    throw new Error(msg ?? "Request failed");
  }
  return json.data as T;
}

export function useRepositories() {
  return useQuery<Repository[]>({
    queryKey: ["repositories"],
    queryFn: () => apiFetch<Repository[]>(BASE),
  });
}

export function useConnectRepository() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      projectId: string;
      source: "zip" | "github";
      credentialId?: string;
      repoOwner?: string;
      repoName?: string;
      branch?: string;
      repoUrl?: string;
      defaultBranch?: string;
      description?: string;
      isPrivate?: boolean;
    }) =>
      apiFetch<Repository>(`${BASE}/connect`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["repositories"] }),
  });
}

export function useDisconnectRepository() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string }>(`${BASE}/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["repositories"] }),
  });
}

export function useUpdateBranch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, branch }: { id: string; branch: string }) =>
      apiFetch<Repository>(`${BASE}/${id}/branch`, {
        method: "PATCH",
        body: JSON.stringify({ branch }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["repositories"] }),
  });
}

export function useBrowseGitHub(
  credentialId: string | null,
  query: string,
  page: number,
) {
  return useQuery<{ repos: GitHubRepo[]; page: number; perPage: number }>({
    queryKey: ["github-browse", credentialId, query, page],
    queryFn: () => {
      const params = new URLSearchParams({
        credentialId: credentialId!,
        page: String(page),
        perPage: "30",
      });
      if (query) params.set("q", query);
      return apiFetch<{ repos: GitHubRepo[]; page: number; perPage: number }>(
        `${BASE}/browse?${params.toString()}`,
      );
    },
    enabled: !!credentialId,
  });
}

export function useBranches(
  credentialId: string | null,
  owner: string | null,
  repo: string | null,
) {
  return useQuery<GitHubBranch[]>({
    queryKey: ["github-branches", credentialId, owner, repo],
    queryFn: () => {
      const params = new URLSearchParams({
        credentialId: credentialId!,
        owner: owner!,
        repo: repo!,
      });
      return apiFetch<GitHubBranch[]>(`${BASE}/branches?${params.toString()}`);
    },
    enabled: !!(credentialId && owner && repo),
  });
}

export function useGenerateWebhookSecret() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (repoId: string) =>
      apiFetch<{ repoId: string; webhookSecret: string; webhookUrl: string }>(
        `${BASE}/${repoId}/webhook-secret`,
        { method: "POST" },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["repositories"] });
      qc.invalidateQueries({ queryKey: ["project-settings"] });
    },
  });
}

export interface WebhookDelivery {
  id: string;
  repoFullName: string;
  ref: string | null;
  status: "accepted" | "ignored" | "rejected";
  reason: string;
  githubDeliveryId: string | null;
  receivedAt: string;
}

export function useWebhookDeliveries(repoId: string | null) {
  return useQuery<WebhookDelivery[]>({
    queryKey: ["webhook-deliveries", repoId],
    queryFn: () =>
      apiFetch<WebhookDelivery[]>(`${BASE}/${repoId}/webhook-deliveries`),
    enabled: !!repoId,
    refetchInterval: 30_000, // Poll every 30 s so the list stays fresh
  });
}

export function useProjectSettings(projectId: string) {
  return useQuery<{ settings: ProjectSettingsRecord | null; repository: Repository | null }>({
    queryKey: ["project-settings", projectId],
    queryFn: () =>
      apiFetch<{ settings: ProjectSettingsRecord | null; repository: Repository | null }>(
        `/api/v1/projects/${projectId}/settings`,
      ),
    enabled: !!projectId,
  });
}

export function useUpdateProjectSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      ...patch
    }: {
      projectId: string;
      repositoryId?: string | null;
      branch?: string | null;
      deploymentTarget?: string | null;
      credentialId?: string | null;
    }) =>
      apiFetch<{ settings: ProjectSettingsRecord; repository: Repository | null }>(
        `/api/v1/projects/${projectId}/settings`,
        { method: "PUT", body: JSON.stringify(patch) },
      ),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["project-settings", variables.projectId] });
      qc.invalidateQueries({ queryKey: ["repositories"] });
    },
  });
}
