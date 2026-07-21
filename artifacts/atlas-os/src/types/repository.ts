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
  /** True when a webhook secret has been configured; the secret value is never returned by the API. */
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

export interface ProjectSettingsRecord {
  id: string;
  projectId: string;
  repositoryId: string | null;
  branch: string | null;
  deploymentTarget: string | null;
  credentialId: string | null;
  updatedAt: string;
}

export const SOURCE_LABELS: Record<RepositorySource, string> = {
  zip: "ZIP Upload",
  github: "GitHub",
};

export const STATUS_COLORS: Record<RepositoryStatus, string> = {
  connected: "text-green-400",
  disconnected: "text-zinc-400",
  error: "text-red-400",
};

export const STATUS_BG: Record<RepositoryStatus, string> = {
  connected: "bg-green-900/40 text-green-300",
  disconnected: "bg-zinc-800 text-zinc-300",
  error: "bg-red-900/40 text-red-300",
};
