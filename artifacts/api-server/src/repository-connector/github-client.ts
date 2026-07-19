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

// ─── File Tree & Content ──────────────────────────────────────────────────────

export interface GitHubTreeEntry {
  path: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
}

interface GitHubTreeResponse {
  sha: string;
  tree: GitHubTreeEntry[];
  truncated: boolean;
}

interface GitHubRef {
  object: { sha: string };
}

interface GitHubContentsFile {
  type: string;
  encoding: string;
  content: string;
}

/**
 * Fetch the current HEAD commit SHA for a branch.
 * Returns null if the branch is not found or the request fails.
 */
export async function getBranchSha(
  token: string,
  owner: string,
  repo: string,
  branch = "main",
): Promise<string | null> {
  const branchesToTry = Array.from(new Set([branch, "main", "master"]));
  for (const b of branchesToTry) {
    try {
      const ref = await ghFetch<{ object: { sha: string } }>(
        `/repos/${owner}/${repo}/git/refs/heads/${b}`,
        token,
      );
      return ref.object.sha;
    } catch {
      // try next
    }
  }
  return null;
}

/**
 * Fetch the full file tree for a repository branch.
 * Returns all blob and tree entries recursively.
 * Falls back from `branch` → "main" → "master" if the ref is not found.
 */
export async function getRepoTree(
  token: string,
  owner: string,
  repo: string,
  branch = "main",
): Promise<GitHubTreeEntry[]> {
  // Resolve the branch SHA via refs; fall back to "main" then "master"
  const branchesToTry = Array.from(new Set([branch, "main", "master"]));
  let commitSha: string | null = null;

  for (const b of branchesToTry) {
    try {
      const ref = await ghFetch<GitHubRef>(
        `/repos/${owner}/${repo}/git/refs/heads/${b}`,
        token,
      );
      commitSha = ref.object.sha;
      break;
    } catch {
      // try next branch name
    }
  }

  if (!commitSha) {
    // Last resort: use the repo default branch info
    const info = await ghFetch<{ default_branch: string }>(
      `/repos/${owner}/${repo}`,
      token,
    );
    const ref = await ghFetch<GitHubRef>(
      `/repos/${owner}/${repo}/git/refs/heads/${info.default_branch}`,
      token,
    );
    commitSha = ref.object.sha;
  }

  const tree = await ghFetch<GitHubTreeResponse>(
    `/repos/${owner}/${repo}/git/trees/${commitSha}`,
    token,
    { recursive: "1" },
  );

  return tree.tree;
}

/**
 * Fetch the text content of a single file at the given ref.
 * Returns null if the file is binary, too large, or not found.
 */
export async function getFileContent(
  token: string,
  owner: string,
  repo: string,
  filePath: string,
  branch = "main",
): Promise<string | null> {
  try {
    const result = await ghFetch<GitHubContentsFile>(
      `/repos/${owner}/${repo}/contents/${filePath}`,
      token,
      { ref: branch },
    );
    if (result.type !== "file") return null;
    if (result.encoding === "base64") {
      return Buffer.from(result.content.replace(/\n/g, ""), "base64").toString("utf-8");
    }
    return null;
  } catch {
    return null;
  }
}
