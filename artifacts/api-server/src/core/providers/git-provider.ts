/**
 * Atlas OS — Git Provider Interface
 *
 * Abstracts Git hosting platforms.
 * Sprint 3+ implementations: GitHub, GitLab, Bitbucket.
 */
import type { IProvider } from "./types";

export interface GitRepository {
  id: string;
  name: string;
  fullName: string;
  cloneUrl: string;
  defaultBranch: string;
  private: boolean;
  description?: string;
}

export interface GitCommit {
  sha: string;
  message: string;
  author: string;
  timestamp: Date;
}

export interface IGitProvider extends IProvider {
  /** List repositories accessible to the configured credentials */
  listRepositories(): Promise<GitRepository[]>;

  /** Get a single repository by full name */
  getRepository(fullName: string): Promise<GitRepository>;

  /** List recent commits on a branch */
  listCommits(repo: string, branch?: string, limit?: number): Promise<GitCommit[]>;

  /** Create a webhook for repository events */
  createWebhook(repo: string, callbackUrl: string, events: string[]): Promise<{ webhookId: string }>;

  /** Remove a webhook */
  deleteWebhook(repo: string, webhookId: string): Promise<void>;
}
