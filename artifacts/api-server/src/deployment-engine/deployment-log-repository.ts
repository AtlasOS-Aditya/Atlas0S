import { eq, asc } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import { deploymentRunLogs } from "@workspace/db/schema";
import type { DeploymentLog, DeploymentLogLevel } from "./types";

type Row = typeof deploymentRunLogs.$inferSelect;

function rowToLog(row: Row): DeploymentLog {
  return {
    id: row.id,
    runId: row.runId,
    step: row.step,
    provider: row.provider,
    level: row.level as DeploymentLogLevel,
    message: row.message,
    timestamp: row.timestamp.toISOString(),
  };
}

export class DeploymentLogRepository {
  private static instance: DeploymentLogRepository;
  static getInstance(): DeploymentLogRepository {
    if (!DeploymentLogRepository.instance)
      DeploymentLogRepository.instance = new DeploymentLogRepository();
    return DeploymentLogRepository.instance;
  }

  async append(
    runId: string,
    step: string,
    level: DeploymentLogLevel,
    message: string,
    provider?: string,
  ): Promise<DeploymentLog> {
    const rows = await db
      .insert(deploymentRunLogs)
      .values({
        id: uuidv4(),
        runId,
        step,
        provider: provider ?? null,
        level,
        message,
        timestamp: new Date(),
      })
      .returning();
    return rowToLog(rows[0]);
  }

  async listByRun(runId: string): Promise<DeploymentLog[]> {
    const rows = await db
      .select()
      .from(deploymentRunLogs)
      .where(eq(deploymentRunLogs.runId, runId))
      .orderBy(asc(deploymentRunLogs.timestamp));
    return rows.map(rowToLog);
  }
}

export const deploymentLogRepository = DeploymentLogRepository.getInstance();
