/**
 * Git Provider Plugin Interface
 * Abstracts VCS integrations (GitHub, GitLab, Bitbucket)
 * Sprint 2+: Implement concrete providers
 */
export interface GitRepository {
  id: string;
  name: string;
  fullName: string;
  cloneUrl: string;
  defaultBranch: string;
  private: boolean;
}

export interface IGitProviderPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  listRepositories(): Promise<GitRepository[]>;
  getRepository(repoId: string): Promise<GitRepository | null>;
  cloneRepository(repoId: string, targetPath: string): Promise<void>;
}
