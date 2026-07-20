import { and, eq, isNull, lt, or } from "drizzle-orm";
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
    // Never expose the raw secret — callers only need to know whether one is set
    hasWebhookSecret: row.webhookSecret !== null && row.webhookSecret !== "",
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

  /**
   * Advance `lastKnownSha` forward only — never backward.
   *
   * The UPDATE is guarded by `WHERE lastSyncedAt IS NULL OR lastSyncedAt < syncedAt`
   * so that a GitHub re-delivery of an older push (e.g. a retry after a timeout)
   * that arrives after a newer push has already been stored will be silently
   * ignored rather than overwriting the later SHA.
   *
   * Use this in place of `updateSyncInfo` wherever the caller cannot guarantee
   * that deliveries arrive in chronological order.
   */
  async advanceSyncInfo(
    id: string,
    sha: string,
    syncedAt: Date,
  ): Promise<void> {
    await db
      .update(repositories)
      .set({ lastKnownSha: sha, lastSyncedAt: syncedAt, updatedAt: new Date() })
      .where(
        and(
          eq(repositories.id, id),
          or(isNull(repositories.lastSyncedAt), lt(repositories.lastSyncedAt, syncedAt)),
        ),
      );
  }

  /**
   * Find ALL GitHub repositories matching owner + name across all projects.
   * Multiple projects can link the same repo; we trigger analysis for each.
   * The rows also carry the raw webhookSecret for HMAC verification — that
   * field is intentionally omitted from the public Repository DTO.
   */
  async findAllByOwnerAndName(
    owner: string,
    name: string,
  ): Promise<Array<{ repo: Repository; webhookSecret: string | null }>> {
    const rows = await db
      .select()
      .from(repositories)
      .where(
        and(
          eq(repositories.source, "github"),
          eq(repositories.repoOwner, owner),
          eq(repositories.repoName, name),
        ),
      );
    return rows.map((row) => ({
      repo: rowToRepository(row),
      // Raw secret is only available here — never goes through the DTO layer
      webhookSecret: row.webhookSecret ?? null,
    }));
  }

  /**
   * Store or rotate the webhook secret for ALL repository links that share
   * the same GitHub owner + name.
   *
   * GitHub delivers one payload to one URL, so every Atlas project that links
   * the same GitHub repo must share the same signing secret — the secret
   * belongs to the GitHub repo, not to any individual Atlas project link.
   * Rotating atomically here prevents secrets from diverging across links,
   * which would cause legitimate deliveries to fail signature verification.
   */
  async updateWebhookSecretForRepo(
    owner: string,
    name: string,
    secret: string,
  ): Promise<void> {
    await db
      .update(repositories)
      .set({ webhookSecret: secret, updatedAt: new Date() })
      .where(
        and(
          eq(repositories.source, "github"),
          eq(repositories.repoOwner, owner),
          eq(repositories.repoName, name),
        ),
      );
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
