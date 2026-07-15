import { eq, desc, and, inArray, lt } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import { deploymentRuns } from "@workspace/db/schema";
import type { DeploymentRun, DeploymentRunStatus } from "./types";

type Row = typeof deploymentRuns.$inferSelect;

function rowToRun(row: Row): DeploymentRun {
  return {
    id: row.id,
    projectId: row.projectId,
    planId: row.planId,
    status: row.status as DeploymentRunStatus,
    triggeredAt: row.triggeredAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    errorMessage: row.errorMessage,
    frontendUrl: row.frontendUrl,
    backendUrl: row.backendUrl,
    databaseUrl: row.databaseUrl,
    frontendProvider: row.frontendProvider,
    backendProvider: row.backendProvider,
    databaseProvider: row.databaseProvider,
    metadata: (row.metadata as Record<string, unknown>) ?? null,
  };
}

export class DeploymentRunRepository {
  private static instance: DeploymentRunRepository;
  static getInstance(): DeploymentRunRepository {
    if (!DeploymentRunRepository.instance)
      DeploymentRunRepository.instance = new DeploymentRunRepository();
    return DeploymentRunRepository.instance;
  }

  async create(projectId: string, planId: string | null, metadata?: Record<string, unknown>): Promise<DeploymentRun> {
    const rows = await db
      .insert(deploymentRuns)
      .values({
        id: uuidv4(),
        projectId,
        planId,
        status: "queued",
        triggeredAt: new Date(),
        updatedAt: new Date(),
        metadata: metadata ?? null,
      })
      .returning();
    return rowToRun(rows[0]);
  }

  async findById(id: string): Promise<DeploymentRun | null> {
    const rows = await db.select().from(deploymentRuns).where(eq(deploymentRuns.id, id));
    return rows[0] ? rowToRun(rows[0]) : null;
  }

  async listByProject(projectId: string): Promise<DeploymentRun[]> {
    const rows = await db
      .select()
      .from(deploymentRuns)
      .where(eq(deploymentRuns.projectId, projectId))
      .orderBy(desc(deploymentRuns.triggeredAt));
    return rows.map(rowToRun);
  }

  async listAll(): Promise<DeploymentRun[]> {
    const rows = await db
      .select()
      .from(deploymentRuns)
      .orderBy(desc(deploymentRuns.triggeredAt));
    return rows.map(rowToRun);
  }

  /**
   * Find deployment runs in a non-terminal in-progress state whose
   * updated_at is older than the given cutoff date.
   *
   * Used by orphan recovery on startup (C-002) to detect runs that were
   * interrupted by a server restart and never reached a terminal state.
   */
  async findOrphaned(olderThan: Date): Promise<DeploymentRun[]> {
    const rows = await db
      .select()
      .from(deploymentRuns)
      .where(
        and(
          inArray(deploymentRuns.status, [
            "preparing",
            "deploying_frontend",
            "deploying_backend",
            "connecting_database",
          ]),
          lt(deploymentRuns.updatedAt, olderThan),
        ),
      );
    return rows.map(rowToRun);
  }

  async setStatus(id: string, status: DeploymentRunStatus, extra?: {
    errorMessage?: string;
    frontendUrl?: string;
    backendUrl?: string;
    databaseUrl?: string;
    frontendProvider?: string;
    backendProvider?: string;
    databaseProvider?: string;
    completedAt?: Date;
  }): Promise<void> {
    await db
      .update(deploymentRuns)
      .set({
        status,
        updatedAt: new Date(),
        ...(extra?.errorMessage !== undefined && { errorMessage: extra.errorMessage }),
        ...(extra?.frontendUrl !== undefined && { frontendUrl: extra.frontendUrl }),
        ...(extra?.backendUrl !== undefined && { backendUrl: extra.backendUrl }),
        ...(extra?.databaseUrl !== undefined && { databaseUrl: extra.databaseUrl }),
        ...(extra?.frontendProvider !== undefined && { frontendProvider: extra.frontendProvider }),
        ...(extra?.backendProvider !== undefined && { backendProvider: extra.backendProvider }),
        ...(extra?.databaseProvider !== undefined && { databaseProvider: extra.databaseProvider }),
        ...(extra?.completedAt !== undefined && { completedAt: extra.completedAt }),
      })
      .where(eq(deploymentRuns.id, id));
  }
}

export const deploymentRunRepository = DeploymentRunRepository.getInstance();
