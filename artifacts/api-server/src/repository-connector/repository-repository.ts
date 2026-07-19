import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import { repositories } from "@workspace/db/schema";
import type {
  Repository,
  RepositorySource,
  RepositoryStatus,
  ConnectRepositoryInput,
} from "./types";

type RepoRow = typeof repositories.$inferSelect;

function rowToRepository(row: RepoRow): Repository {
  return {
    id: row.id,
    projectId: row.projectId,
    source: row.source as RepositorySource,
    repoName: row.repoName,
    repoOwner: row.repoOwner,
    repoUrl: row.repoUrl,
    branch: row.branch,
    defaultBranch: row.defaultBranch,
    description: row.description,
    isPrivate: row.isPrivate,
    status: row.status as RepositoryStatus,
    lastKnownSha: row.lastKnownSha ?? null,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    connectedAt: row.connectedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class RepositoryRepository {
  private static instance: RepositoryRepository;
  static getInstance(): RepositoryRepository {
    if (!RepositoryRepository.instance)
      RepositoryRepository.instance = new RepositoryRepository();
    return RepositoryRepository.instance;
  }

  async list(): Promise<Repository[]> {
    const rows = await db
      .select()
      .from(repositories)
      .orderBy(repositories.connectedAt);
    return rows.map(rowToRepository);
  }

  async findByProject(projectId: string): Promise<Repository[]> {
    const rows = await db
      .select()
      .from(repositories)
      .where(eq(repositories.projectId, projectId));
    return rows.map(rowToRepository);
  }

  async findById(id: string): Promise<Repository | null> {
    const rows = await db
      .select()
      .from(repositories)
      .where(eq(repositories.id, id));
    return rows[0] ? rowToRepository(rows[0]) : null;
  }

  async create(input: ConnectRepositoryInput): Promise<Repository> {
    const rows = await db
      .insert(repositories)
      .values({
        id: uuidv4(),
        projectId: input.projectId,
        source: input.source,
        repoName: input.repoName ?? null,
        repoOwner: input.repoOwner ?? null,
        repoUrl: input.repoUrl ?? null,
        branch: input.branch ?? "main",
        defaultBranch: input.defaultBranch ?? null,
        description: input.description ?? null,
        isPrivate: input.isPrivate ?? false,
        status: "connected",
        connectedAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    return rowToRepository(rows[0]);
  }

  async update(
    id: string,
    patch: Partial<ConnectRepositoryInput> & { status?: RepositoryStatus },
  ): Promise<Repository | null> {
    const rows = await db
      .update(repositories)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(repositories.id, id))
      .returning();
    return rows[0] ? rowToRepository(rows[0]) : null;
  }

  async updateSyncInfo(
    id: string,
    sha: string,
    syncedAt: Date,
  ): Promise<void> {
    await db
      .update(repositories)
      .set({ lastKnownSha: sha, lastSyncedAt: syncedAt, updatedAt: new Date() })
      .where(eq(repositories.id, id));
  }

  async delete(id: string): Promise<boolean> {
    const result = await db
      .delete(repositories)
      .where(eq(repositories.id, id))
      .returning({ id: repositories.id });
    return result.length > 0;
  }
}

export const repositoryRepository = RepositoryRepository.getInstance();
