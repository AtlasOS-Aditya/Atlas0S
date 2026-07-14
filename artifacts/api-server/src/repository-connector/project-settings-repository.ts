import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import { projectSettings } from "@workspace/db/schema";

export interface ProjectSettingsRecord {
  id: string;
  projectId: string;
  repositoryId: string | null;
  branch: string | null;
  deploymentTarget: string | null;
  credentialId: string | null;
  updatedAt: string;
}

type Row = typeof projectSettings.$inferSelect;

function rowToRecord(row: Row): ProjectSettingsRecord {
  return {
    id: row.id,
    projectId: row.projectId,
    repositoryId: row.repositoryId,
    branch: row.branch,
    deploymentTarget: row.deploymentTarget,
    credentialId: row.credentialId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ProjectSettingsRepository {
  private static instance: ProjectSettingsRepository;
  static getInstance(): ProjectSettingsRepository {
    if (!ProjectSettingsRepository.instance)
      ProjectSettingsRepository.instance = new ProjectSettingsRepository();
    return ProjectSettingsRepository.instance;
  }

  async getByProject(projectId: string): Promise<ProjectSettingsRecord | null> {
    const rows = await db
      .select()
      .from(projectSettings)
      .where(eq(projectSettings.projectId, projectId));
    return rows[0] ? rowToRecord(rows[0]) : null;
  }

  async upsert(
    projectId: string,
    patch: Partial<{
      repositoryId: string | null;
      branch: string | null;
      deploymentTarget: string | null;
      credentialId: string | null;
    }>,
  ): Promise<ProjectSettingsRecord> {
    const existing = await this.getByProject(projectId);
    if (existing) {
      const rows = await db
        .update(projectSettings)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(projectSettings.projectId, projectId))
        .returning();
      return rowToRecord(rows[0]);
    }
    const rows = await db
      .insert(projectSettings)
      .values({
        id: uuidv4(),
        projectId,
        repositoryId: patch.repositoryId ?? null,
        branch: patch.branch ?? null,
        deploymentTarget: patch.deploymentTarget ?? null,
        credentialId: patch.credentialId ?? null,
        updatedAt: new Date(),
      })
      .returning();
    return rowToRecord(rows[0]);
  }
}

export const projectSettingsRepository =
  ProjectSettingsRepository.getInstance();
