import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  Provider,
  ProviderType,
  ProviderStats,
  CompatibilityScore,
  ComparisonResult,
  RecommendationResult,
  ProjectProfile,
} from "@/types/provider";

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

// ─── Queries ──────────────────────────────────────────────────────────────────

export function useProviders(params?: {
  type?: ProviderType;
  freeTier?: boolean;
  search?: string;
  tag?: string;
}) {
  const query = new URLSearchParams();
  if (params?.type)     query.set("type", params.type);
  if (params?.freeTier) query.set("freeTier", "true");
  if (params?.search)   query.set("search", params.search);
  if (params?.tag)      query.set("tag", params.tag);
  const qs = query.toString();

  return useQuery<{ data: Provider[]; meta: { total: number } }>({
    queryKey: ["providers", params],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/v1/providers${qs ? `?${qs}` : ""}`);
      const json = await res.json();
      return { data: json.data as Provider[], meta: json.meta ?? { total: json.data?.length ?? 0 } };
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useProvider(idOrSlug: string | undefined) {
  return useQuery<{ provider: Provider; capabilities: ReturnType<any> }>({
    queryKey: ["provider", idOrSlug],
    enabled:  !!idOrSlug,
    queryFn:  () => apiFetch(`/api/v1/providers/${idOrSlug}`),
    staleTime: 5 * 60 * 1000,
  });
}

export function useProviderStats() {
  return useQuery<ProviderStats>({
    queryKey: ["provider-stats"],
    queryFn:  () => apiFetch("/api/v1/providers/stats"),
    staleTime: 10 * 60 * 1000,
  });
}

export function useProviderHealth(type?: ProviderType) {
  const qs = type ? `?type=${type}` : "";
  return useQuery({
    queryKey: ["provider-health", type],
    queryFn:  () => apiFetch(`/api/v1/providers/health${qs}`),
    staleTime: 2 * 60 * 1000,
  });
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export function useCompareProviders() {
  return useMutation<ComparisonResult, Error, string[]>({
    mutationFn: (providerIds) =>
      apiFetch("/api/v1/providers/compare", {
        method: "POST",
        body:   JSON.stringify({ providerIds }),
      }),
  });
}

export function useRecommendProviders() {
  return useMutation<RecommendationResult, Error, { type: ProviderType; profile?: Partial<ProjectProfile>; topN?: number }>({
    mutationFn: ({ type, profile, topN }) =>
      apiFetch("/api/v1/providers/recommend", {
        method: "POST",
        body:   JSON.stringify({ type, profile, topN }),
      }),
  });
}

export function useCompatibilityScore() {
  return useMutation<CompatibilityScore[], Error, { type: ProviderType; profile?: Partial<ProjectProfile> }>({
    mutationFn: ({ type, profile }) =>
      apiFetch("/api/v1/providers/compatibility", {
        method: "POST",
        body:   JSON.stringify({ type, profile }),
      }),
  });
}

export function useDiscoverProviders() {
  return useMutation<any, Error, Partial<ProjectProfile> & { dependencies?: string[] }>({
    mutationFn: (body) =>
      apiFetch("/api/v1/providers/discover", {
        method: "POST",
        body:   JSON.stringify(body),
      }),
  });
}
