/**
 * Intelligence Repository — data access for project_intelligence table
 */
import { eq, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  projectIntelligenceTable,
  type ProjectIntelligence,
  type InsertProjectIntelligence,
} from "@workspace/db/schema";
import type { IntelligenceReport } from "../intelligence/types";

export class IntelligenceRepository {
  async create(data: InsertProjectIntelligence): Promise<ProjectIntelligence> {
    const [row] = await db.insert(projectIntelligenceTable).values(data).returning();
    if (!row) throw new Error("Failed to create intelligence record");
    return row;
  }

  async findLatestByProject(projectId: string): Promise<ProjectIntelligence | null> {
    const rows = await db
      .select()
      .from(projectIntelligenceTable)
      .where(eq(projectIntelligenceTable.projectId, projectId))
      .orderBy(desc(projectIntelligenceTable.triggeredAt))
      .limit(1);
    return rows[0] ?? null;
  }

  async findById(id: string): Promise<ProjectIntelligence | null> {
    const rows = await db
      .select()
      .from(projectIntelligenceTable)
      .where(eq(projectIntelligenceTable.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async setRunning(id: string): Promise<void> {
    await db
      .update(projectIntelligenceTable)
      .set({ status: "running", startedAt: new Date() })
      .where(eq(projectIntelligenceTable.id, id));
  }

  async setCompleted(id: string, report: IntelligenceReport): Promise<void> {
    await db
      .update(projectIntelligenceTable)
      .set({ status: "completed", report: report as unknown as Record<string, unknown>, completedAt: new Date() })
      .where(eq(projectIntelligenceTable.id, id));
  }

  async setFailed(id: string, error: string): Promise<void> {
    await db
      .update(projectIntelligenceTable)
      .set({ status: "failed", error, completedAt: new Date() })
      .where(eq(projectIntelligenceTable.id, id));
  }

  async deleteByProject(projectId: string): Promise<void> {
    await db
      .delete(projectIntelligenceTable)
      .where(eq(projectIntelligenceTable.projectId, projectId));
  }
}

export const intelligenceRepository = new IntelligenceRepository();
