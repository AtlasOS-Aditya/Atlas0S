/**
 * Project History Repository — data access for project_history table
 */
import { eq, desc, count } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  projectHistoryTable,
  type InsertProjectHistory,
  type ProjectHistory,
} from "@workspace/db/schema";
import type { PaginatedResult } from "./project-repository";

export class ProjectHistoryRepository {
  async create(data: InsertProjectHistory): Promise<ProjectHistory> {
    const rows = await db
      .insert(projectHistoryTable)
      .values(data)
      .returning();
    return rows[0]!;
  }

  async listByProject(
    projectId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResult<ProjectHistory>> {
    const offset = (page - 1) * limit;

    const [rows, [{ total }]] = await Promise.all([
      db
        .select()
        .from(projectHistoryTable)
        .where(eq(projectHistoryTable.projectId, projectId))
        .orderBy(desc(projectHistoryTable.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(projectHistoryTable)
        .where(eq(projectHistoryTable.projectId, projectId)),
    ]);

    return { items: rows, total: Number(total), page, limit };
  }

  async getRecentActivity(
    limit = 20,
  ): Promise<(ProjectHistory & { projectName: string })[]> {
    const rows = await db.execute<{
      id: string;
      project_id: string;
      action: string;
      description: string;
      metadata: unknown;
      created_at: Date;
      project_name: string;
    }>(
      `SELECT ph.*, p.name as project_name
       FROM project_history ph
       JOIN projects p ON p.id = ph.project_id
       ORDER BY ph.created_at DESC
       LIMIT ${Number(limit)}`,
    );

    return (rows.rows ?? []).map((r) => ({
      id: r.id,
      projectId: r.project_id,
      action: r.action as ProjectHistory["action"],
      description: r.description,
      metadata: r.metadata as Record<string, unknown> | null,
      createdAt: new Date(r.created_at),
      projectName: r.project_name,
    }));
  }
}

export const projectHistoryRepository = new ProjectHistoryRepository();
