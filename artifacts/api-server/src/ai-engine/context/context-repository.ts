import { db } from "@workspace/db";
import { projectAiContextTable, projectDecisionTable } from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";
import type { AIContext, Decision } from "../types";

/**
 * ContextRepository — persistence layer for AIContext snapshots and Decisions.
 */
export class ContextRepository {
  // ── Context ────────────────────────────────────────────────────────────────

  async createContext(data: {
    id: string;
    projectId: string;
    version: number;
    intelligenceId?: string;
    graphId?: string;
  }) {
    await db.insert(projectAiContextTable).values({
      id: data.id,
      projectId: data.projectId,
      version: data.version,
      status: "building",
      intelligenceId: data.intelligenceId ?? null,
      graphId: data.graphId ?? null,
    });
  }

  async setContextReady(id: string, context: AIContext) {
    await db
      .update(projectAiContextTable)
      .set({ status: "ready", context: context as unknown as Record<string, unknown>, completedAt: new Date() })
      .where(eq(projectAiContextTable.id, id));
  }

  async setContextFailed(id: string, error: string) {
    await db
      .update(projectAiContextTable)
      .set({ status: "failed", error, completedAt: new Date() })
      .where(eq(projectAiContextTable.id, id));
  }

  async findLatestContext(projectId: string) {
    const rows = await db
      .select()
      .from(projectAiContextTable)
      .where(and(eq(projectAiContextTable.projectId, projectId), eq(projectAiContextTable.status, "ready")))
      .orderBy(desc(projectAiContextTable.version))
      .limit(1);
    return rows[0] ?? null;
  }

  async findContextById(id: string) {
    const rows = await db
      .select()
      .from(projectAiContextTable)
      .where(eq(projectAiContextTable.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async findContextStatus(projectId: string) {
    const rows = await db
      .select({
        status: projectAiContextTable.status,
        version: projectAiContextTable.version,
        builtAt: projectAiContextTable.builtAt,
        completedAt: projectAiContextTable.completedAt,
        error: projectAiContextTable.error,
      })
      .from(projectAiContextTable)
      .where(eq(projectAiContextTable.projectId, projectId))
      .orderBy(desc(projectAiContextTable.builtAt))
      .limit(1);
    return rows[0] ?? null;
  }

  async findContextHistory(projectId: string) {
    return db
      .select({
        id: projectAiContextTable.id,
        version: projectAiContextTable.version,
        status: projectAiContextTable.status,
        builtAt: projectAiContextTable.builtAt,
        completedAt: projectAiContextTable.completedAt,
        intelligenceId: projectAiContextTable.intelligenceId,
        graphId: projectAiContextTable.graphId,
      })
      .from(projectAiContextTable)
      .where(eq(projectAiContextTable.projectId, projectId))
      .orderBy(desc(projectAiContextTable.version));
  }

  // ── Decisions ──────────────────────────────────────────────────────────────

  async saveDecisions(projectId: string, contextId: string, decisions: Decision[]) {
    if (decisions.length === 0) return;
    await db.insert(projectDecisionTable).values(
      decisions.map(d => ({
        id: d.id,
        projectId,
        contextId,
        decisionType: d.decisionType,
        result: d as unknown as Record<string, unknown>,
        confidence: d.confidence,
      }))
    );
  }

  async findDecisions(projectId: string, contextId?: string) {
    const conditions = contextId
      ? and(eq(projectDecisionTable.projectId, projectId), eq(projectDecisionTable.contextId, contextId))
      : eq(projectDecisionTable.projectId, projectId);

    return db
      .select()
      .from(projectDecisionTable)
      .where(conditions)
      .orderBy(desc(projectDecisionTable.createdAt));
  }

  async findDecisionHistory(projectId: string) {
    return db
      .select({
        id: projectDecisionTable.id,
        contextId: projectDecisionTable.contextId,
        decisionType: projectDecisionTable.decisionType,
        confidence: projectDecisionTable.confidence,
        createdAt: projectDecisionTable.createdAt,
      })
      .from(projectDecisionTable)
      .where(eq(projectDecisionTable.projectId, projectId))
      .orderBy(desc(projectDecisionTable.createdAt));
  }
}

export const contextRepository = new ContextRepository();
