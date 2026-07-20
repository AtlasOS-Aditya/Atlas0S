export type RepositorySource = "zip" | "github";
export type RepositoryStatus = "connected" | "disconnected" | "error";

export interface Repository {
  id: string;
  projectId: string;
  source: RepositorySource;
  repoName: string | null;
  repoOwner: string | null;
  repoUrl: string | null;
  branch: string | null;
  defaultBranch: string | null;
  description: string | null;
  isPrivate: boolean | null;
  status: RepositoryStatus;
  lastKnownSha: string | null;
  lastSyncedAt: string | null;
  /** True when a webhook secret has been set; the secret value is never returned in list/get responses. */
  hasWebhookSecret: boolean;
  connectedAt: string;
  updatedAt: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  private: boolean;
  html_url: string;
  description: string | null;
  default_branch: string;
  updated_at: string;
  language: string | null;
  stargazers_count: number;
}

export interface GitHubBranch {
  name: string;
  protected: boolean;
}

export interface ConnectRepositoryInput {
  projectId: string;
  source: RepositorySource;
  /** Required for github source */
  repoOwner?: string;
  repoName?: string;
  repoUrl?: string;
  branch?: string;
  defaultBranch?: string;
  description?: string;
  isPrivate?: boolean;
}
