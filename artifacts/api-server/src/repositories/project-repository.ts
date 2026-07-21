/**
 * Project Repository — data access layer for projects table
 */
import { eq, and, desc, count, sql, gte } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  projectsTable,
  type InsertProject,
  type Project,
} from "@workspace/db/schema";

export interface ListProjectsFilter {
  status?: "active" | "archived" | "all";
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export class ProjectRepository {
  async findById(id: string): Promise<Project | null> {
    const rows = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async list(
    filter: ListProjectsFilter = {},
  ): Promise<PaginatedResult<Project>> {
    const { status = "active", page = 1, limit = 20 } = filter;
    const offset = (page - 1) * limit;

    const conditions =
      status === "all"
        ? undefined
        : eq(projectsTable.status, status as "active" | "archived");

    const [rows, [{ total }]] = await Promise.all([
      db
        .select()
        .from(projectsTable)
        .where(conditions)
        .orderBy(desc(projectsTable.updatedAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(projectsTable)
        .where(conditions),
    ]);

    return { items: rows, total: Number(total), page, limit };
  }

  async create(data: InsertProject): Promise<Project> {
    const rows = await db.insert(projectsTable).values(data).returning();
    return rows[0]!;
  }

  async update(
    id: string,
    data: Partial<Omit<InsertProject, "id">>,
  ): Promise<Project | null> {
    const rows = await db
      .update(projectsTable)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(projectsTable.id, id))
      .returning();
    return rows[0] ?? null;
  }

  async delete(id: string): Promise<boolean> {
    const rows = await db
      .delete(projectsTable)
      .where(eq(projectsTable.id, id))
      .returning();
    return rows.length > 0;
  }

  /**
   * Returns every project ID in the table (no pagination).
   *
   * Used by the debounce pruner to identify which rows in webhook_debounce
   * are orphaned (their project has since been deleted).
   */
  async listAllIds(): Promise<string[]> {
    const rows = await db.select({ id: projectsTable.id }).from(projectsTable);
    return rows.map((r) => r.id);
  }

  async getDashboardStats(): Promise<{
    totalProjects: number;
    activeProjects: number;
    archivedProjects: number;
    totalStorageBytes: number;
    totalFiles: number;
    totalUploads: number;
    projectsThisWeek: number;
    uploadsThisWeek: number;
  }> {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const [totals, weekly] = await Promise.all([
      db
        .select({
          totalProjects: count(),
          totalStorageBytes: sql<number>`COALESCE(SUM(${projectsTable.storageUsedBytes}), 0)`,
          totalFiles: sql<number>`COALESCE(SUM(${projectsTable.fileCount}), 0)`,
          totalUploads: sql<number>`COALESCE(SUM(${projectsTable.uploadCount}), 0)`,
          activeProjects: sql<number>`COUNT(*) FILTER (WHERE ${projectsTable.status} = 'active')`,
          archivedProjects: sql<number>`COUNT(*) FILTER (WHERE ${projectsTable.status} = 'archived')`,
        })
        .from(projectsTable),
      db
        .select({
          projectsThisWeek: count(),
          uploadsThisWeek: sql<number>`COALESCE(SUM(${projectsTable.uploadCount}), 0)`,
        })
        .from(projectsTable)
        .where(gte(projectsTable.createdAt, weekAgo)),
    ]);

    const t = totals[0]!;
    const w = weekly[0]!;

    return {
      totalProjects: Number(t.totalProjects),
      activeProjects: Number(t.activeProjects),
      archivedProjects: Number(t.archivedProjects),
      totalStorageBytes: Number(t.totalStorageBytes),
      totalFiles: Number(t.totalFiles),
      totalUploads: Number(t.totalUploads),
      projectsThisWeek: Number(w.projectsThisWeek),
      uploadsThisWeek: Number(w.uploadsThisWeek),
    };
  }
}

export const projectRepository = new ProjectRepository();
