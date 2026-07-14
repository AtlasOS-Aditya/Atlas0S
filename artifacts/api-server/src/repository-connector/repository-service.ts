import { repositoryRepository } from "./repository-repository";
import { credentialRepository } from "../credential-vault/credential-repository";
import {
  listUserRepos,
  listRepoBranches,
  getRepo,
} from "./github-client";
import type {
  Repository,
  ConnectRepositoryInput,
  GitHubRepo,
  GitHubBranch,
} from "./types";

export class RepositoryService {
  private static instance: RepositoryService;
  static getInstance(): RepositoryService {
    if (!RepositoryService.instance)
      RepositoryService.instance = new RepositoryService();
    return RepositoryService.instance;
  }

  async list(): Promise<Repository[]> {
    return repositoryRepository.list();
  }

  async listForProject(projectId: string): Promise<Repository[]> {
    return repositoryRepository.findByProject(projectId);
  }

  async get(id: string): Promise<Repository | null> {
    return repositoryRepository.findById(id);
  }

  async connect(input: ConnectRepositoryInput): Promise<Repository> {
    if (!input.projectId) throw new Error("projectId is required");
    if (input.source === "github" && !input.repoName)
      throw new Error("repoName is required for GitHub repositories");
    return repositoryRepository.create(input);
  }

  async disconnect(id: string): Promise<boolean> {
    return repositoryRepository.delete(id);
  }

  async updateBranch(id: string, branch: string): Promise<Repository | null> {
    return repositoryRepository.update(id, { branch });
  }

  /**
   * Browse GitHub repos for the account associated with the given credentialId.
   * Uses the stored GitHub PAT — no OAuth required.
   */
  async browseGitHub(
    credentialId: string,
    page = 1,
    perPage = 30,
    query?: string,
  ): Promise<{ repos: GitHubRepo[]; page: number; perPage: number }> {
    const token = await credentialRepository.getDecryptedValue(credentialId);
    if (!token) throw new Error("GitHub credential not found");
    const repos = await listUserRepos(token, page, perPage, query);
    return { repos, page, perPage };
  }

  /**
   * List branches for a specific repo.
   */
  async listBranches(
    credentialId: string,
    owner: string,
    repo: string,
  ): Promise<GitHubBranch[]> {
    const token = await credentialRepository.getDecryptedValue(credentialId);
    if (!token) throw new Error("GitHub credential not found");
    return listRepoBranches(token, owner, repo);
  }

  /**
   * Fetch repo metadata from GitHub and connect it to a project.
   */
  async connectFromGitHub(
    projectId: string,
    credentialId: string,
    owner: string,
    repoName: string,
    branch?: string,
  ): Promise<Repository> {
    const token = await credentialRepository.getDecryptedValue(credentialId);
    if (!token) throw new Error("GitHub credential not found");

    const ghRepo = await getRepo(token, owner, repoName);

    return repositoryRepository.create({
      projectId,
      source: "github",
      repoOwner: owner,
      repoName: ghRepo.name,
      repoUrl: ghRepo.html_url,
      branch: branch ?? ghRepo.default_branch,
      defaultBranch: ghRepo.default_branch,
      description: ghRepo.description ?? undefined,
      isPrivate: ghRepo.private,
    });
  }
}

export const repositoryService = RepositoryService.getInstance();
