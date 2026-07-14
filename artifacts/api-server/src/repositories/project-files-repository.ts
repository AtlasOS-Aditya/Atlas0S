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
    // Chunk into batches of 500 — Drizzle builds the VALUES clause recursively
    // and blows the JS call stack when given thousands of rows at once.
    const BATCH = 500;
    const results: ProjectFile[] = [];
    for (let i = 0; i < files.length; i += BATCH) {
      const batch = files.slice(i, i + BATCH);
      const rows = await db.insert(projectFilesTable).values(batch).returning();
      results.push(...rows);
    }
    return results;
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
