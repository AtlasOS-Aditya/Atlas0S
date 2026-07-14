/**
 * Lightweight GitHub REST API client using a PAT token.
 * Reads/browses — no deployments, no webhooks, no GitHub Actions.
 */
import type { GitHubRepo, GitHubBranch } from "./types";

const GITHUB_API = "https://api.github.com";

async function ghFetch<T>(
  path: string,
  token: string,
  params?: Record<string, string>,
): Promise<T> {
  const url = new URL(`${GITHUB_API}${path}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "Atlas-OS/1.0",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`GitHub API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export async function listUserRepos(
  token: string,
  page = 1,
  perPage = 30,
  query?: string,
): Promise<GitHubRepo[]> {
  if (query) {
    // Use search API for query
    const result = await ghFetch<{ items: GitHubRepo[] }>(
      "/search/repositories",
      token,
      {
        q: `${query} user:@me`,
        per_page: String(perPage),
        page: String(page),
      },
    );
    return result.items;
  }
  return ghFetch<GitHubRepo[]>("/user/repos", token, {
    sort: "updated",
    per_page: String(perPage),
    page: String(page),
    type: "all",
  });
}

export async function listRepoBranches(
  token: string,
  owner: string,
  repo: string,
): Promise<GitHubBranch[]> {
  return ghFetch<GitHubBranch[]>(`/repos/${owner}/${repo}/branches`, token, {
    per_page: "50",
  });
}

export async function getRepo(
  token: string,
  owner: string,
  repo: string,
): Promise<GitHubRepo> {
  return ghFetch<GitHubRepo>(`/repos/${owner}/${repo}`, token);
}

export async function getAuthenticatedUser(
  token: string,
): Promise<{ login: string; name: string | null; avatar_url: string }> {
  return ghFetch("/user", token);
}
