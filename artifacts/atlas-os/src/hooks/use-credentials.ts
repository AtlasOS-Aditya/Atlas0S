import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Credential, CredentialProvider, TestResult } from "@/types/credential";

const BASE = "/api/v1/credentials";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = (await res.json()) as { success: boolean; data?: T; error?: string };
  if (!json.success) throw new Error(json.error ?? "Request failed");
  return json.data as T;
}

export function useCredentials() {
  return useQuery<Credential[]>({
    queryKey: ["credentials"],
    queryFn: () => apiFetch<Credential[]>(BASE),
  });
}

export function useCreateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; provider: CredentialProvider; value: string }) =>
      apiFetch<Credential>(BASE, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["credentials"] }),
  });
}

export function useUpdateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      name,
      value,
    }: {
      id: string;
      name?: string;
      value?: string;
    }) =>
      apiFetch<Credential>(`${BASE}/${id}`, {
        method: "PUT",
        body: JSON.stringify({ name, value }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["credentials"] }),
  });
}

export function useDeleteCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string }>(`${BASE}/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["credentials"] }),
  });
}

export function useTestCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<TestResult>(`${BASE}/${id}/test`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["credentials"] }),
  });
}
