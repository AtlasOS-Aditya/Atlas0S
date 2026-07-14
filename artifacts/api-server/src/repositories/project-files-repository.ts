/**
 * Project Files Repository — data access for project_files table
 */
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  projectFilesTable,
  type InsertProjectFile,
  type ProjectFile,
} from "@workspace/db/schema";

export class ProjectFilesRepository {
  async createMany(files: InsertProjectFile[]): Promise<ProjectFile[]> {
    if (files.length === 0) return [];
    return db.insert(projectFilesTable).values(files).returning();
  }

  async findByProject(projectId: string): Promise<ProjectFile[]> {
    return db
      .select()
      .from(projectFilesTable)
      .where(eq(projectFilesTable.projectId, projectId))
      .orderBy(projectFilesTable.path);
  }

  async deleteByProject(projectId: string): Promise<void> {
    await db
      .delete(projectFilesTable)
      .where(eq(projectFilesTable.projectId, projectId));
  }

  async deleteByUpload(uploadId: string): Promise<void> {
    await db
      .delete(projectFilesTable)
      .where(eq(projectFilesTable.uploadId, uploadId));
  }
}

export const projectFilesRepository = new ProjectFilesRepository();
