/**
 * GraphRepository — data access layer for project_knowledge_graph table.
 * Follows the Repository Pattern: callers never touch the DB directly.
 */

import { eq, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  projectKnowledgeGraphTable,
  type ProjectKnowledgeGraph,
  type InsertProjectKnowledgeGraph,
} from "@workspace/db/schema";
import type { KnowledgeGraph } from "./types";

export class GraphRepository {
  async create(data: InsertProjectKnowledgeGraph): Promise<ProjectKnowledgeGraph> {
    const [row] = await db
      .insert(projectKnowledgeGraphTable)
      .values(data)
      .returning();
    if (!row) throw new Error("Failed to create knowledge graph record");
    return row;
  }

  async findLatestByProject(projectId: string): Promise<ProjectKnowledgeGraph | null> {
    const rows = await db
      .select()
      .from(projectKnowledgeGraphTable)
      .where(eq(projectKnowledgeGraphTable.projectId, projectId))
      .orderBy(desc(projectKnowledgeGraphTable.version))
      .limit(1);
    return rows[0] ?? null;
  }

  async findById(id: string): Promise<ProjectKnowledgeGraph | null> {
    const rows = await db
      .select()
      .from(projectKnowledgeGraphTable)
      .where(eq(projectKnowledgeGraphTable.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  /** All versions for a project, newest first (for version history UI) */
  async findVersionHistory(projectId: string): Promise<ProjectKnowledgeGraph[]> {
    return db
      .select()
      .from(projectKnowledgeGraphTable)
      .where(eq(projectKnowledgeGraphTable.projectId, projectId))
      .orderBy(desc(projectKnowledgeGraphTable.version));
  }

  async getNextVersion(projectId: string): Promise<number> {
    const latest = await this.findLatestByProject(projectId);
    return (latest?.version ?? 0) + 1;
  }

  async setReady(id: string, graph: KnowledgeGraph): Promise<void> {
    await db
      .update(projectKnowledgeGraphTable)
      .set({
        status: "ready",
        graph: graph as unknown as Record<string, unknown>,
        completedAt: new Date(),
      })
      .where(eq(projectKnowledgeGraphTable.id, id));
  }

  async setFailed(id: string, error: string): Promise<void> {
    await db
      .update(projectKnowledgeGraphTable)
      .set({ status: "failed", error, completedAt: new Date() })
      .where(eq(projectKnowledgeGraphTable.id, id));
  }

  async deleteByProject(projectId: string): Promise<void> {
    await db
      .delete(projectKnowledgeGraphTable)
      .where(eq(projectKnowledgeGraphTable.projectId, projectId));
  }
}

export const graphRepository = new GraphRepository();
