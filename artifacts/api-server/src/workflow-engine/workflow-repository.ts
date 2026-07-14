import { randomUUID } from "crypto";
import { eq, desc, and, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  workflowDefinitionsTable,
  workflowRunsTable,
  workflowStepRunsTable,
  workflowHistoryTable,
} from "@workspace/db/schema";
import type {
  WorkflowDefinitionData,
  WorkflowRunData,
  StepRunData,
  WorkflowHistoryEntry,
  WorkflowStatus,
  StepStatus,
  WorkflowContext,
} from "./types";

// ============================================================
// WorkflowRepository — Persistence layer (Command Pattern)
// ============================================================

export class WorkflowRepository {
  // ---- Definitions ----

  async saveDefinition(def: WorkflowDefinitionData): Promise<WorkflowDefinitionData> {
    const existing = await db
      .select()
      .from(workflowDefinitionsTable)
      .where(eq(workflowDefinitionsTable.id, def.id))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(workflowDefinitionsTable)
        .set({
          name: def.name,
          type: def.type,
          description: def.description,
          version: def.version,
          steps: def.steps as never,
          variables: def.variables as never,
          tags: def.tags as never,
          updatedAt: new Date(),
        })
        .where(eq(workflowDefinitionsTable.id, def.id));
    } else {
      await db.insert(workflowDefinitionsTable).values({
        id: def.id,
        name: def.name,
        type: def.type,
        description: def.description,
        version: def.version,
        steps: def.steps as never,
        variables: def.variables as never,
        tags: def.tags as never,
      });
    }
    return def;
  }

  async getDefinition(id: string): Promise<WorkflowDefinitionData | null> {
    const rows = await db
      .select()
      .from(workflowDefinitionsTable)
      .where(eq(workflowDefinitionsTable.id, id))
      .limit(1);
    return rows[0] ? this.rowToDefinition(rows[0]) : null;
  }

  async listDefinitions(): Promise<WorkflowDefinitionData[]> {
    const rows = await db
      .select()
      .from(workflowDefinitionsTable)
      .orderBy(desc(workflowDefinitionsTable.updatedAt));
    return rows.map(this.rowToDefinition);
  }

  // ---- Runs ----

  async createRun(
    definitionId: string,
    projectId: string | undefined,
    context: WorkflowContext,
    totalSteps: number,
  ): Promise<WorkflowRunData> {
    const id = randomUUID();
    await db.insert(workflowRunsTable).values({
      id,
      definitionId,
      projectId: projectId ?? null,
      status: "pending",
      currentStepIndex: 0,
      totalSteps,
      context: context as never,
      variables: context.variables as never,
    });

    return this.getRun(id) as Promise<WorkflowRunData>;
  }

  async getRun(id: string): Promise<WorkflowRunData | null> {
    const rows = await db
      .select()
      .from(workflowRunsTable)
      .where(eq(workflowRunsTable.id, id))
      .limit(1);

    if (!rows[0]) return null;
    const run = this.rowToRun(rows[0]);

    // Attach step runs
    const stepRows = await db
      .select()
      .from(workflowStepRunsTable)
      .where(eq(workflowStepRunsTable.runId, id))
      .orderBy(workflowStepRunsTable.stepIndex);
    run.stepRuns = stepRows.map(this.rowToStepRun);

    return run;
  }

  async listRuns(projectId?: string, limit = 50): Promise<WorkflowRunData[]> {
    const conditions = projectId
      ? [eq(workflowRunsTable.projectId, projectId)]
      : [];

    const rows = await db
      .select()
      .from(workflowRunsTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(workflowRunsTable.createdAt))
      .limit(limit);

    return rows.map(this.rowToRun);
  }

  async updateRunStatus(
    id: string,
    status: WorkflowStatus,
    extra: {
      currentStepIndex?: number;
      error?: string | null;
      completedAt?: Date | null;
      variables?: Record<string, unknown>;
    } = {},
  ): Promise<void> {
    await db
      .update(workflowRunsTable)
      .set({
        status,
        currentStepIndex: extra.currentStepIndex,
        error: extra.error ?? null,
        completedAt: extra.completedAt ?? null,
        variables: extra.variables as never,
        updatedAt: new Date(),
        ...(status === "running" && { startedAt: new Date() }),
      })
      .where(eq(workflowRunsTable.id, id));
  }

  // ---- Step Runs ----

  async createStepRun(
    runId: string,
    stepId: string,
    stepName: string,
    stepIndex: number,
    stepType: string,
  ): Promise<StepRunData> {
    const id = randomUUID();
    await db.insert(workflowStepRunsTable).values({
      id,
      runId,
      stepId,
      stepName,
      stepIndex,
      stepType,
      status: "pending",
      attempts: 0,
    });
    const rows = await db
      .select()
      .from(workflowStepRunsTable)
      .where(eq(workflowStepRunsTable.id, id))
      .limit(1);
    return this.rowToStepRun(rows[0]!);
  }

  async updateStepRun(
    id: string,
    update: {
      status?: StepStatus;
      result?: unknown;
      error?: string | null;
      attempts?: number;
      startedAt?: Date;
      completedAt?: Date;
      durationMs?: number;
    },
  ): Promise<void> {
    await db
      .update(workflowStepRunsTable)
      .set({ ...update, result: update.result as never })
      .where(eq(workflowStepRunsTable.id, id));
  }

  // ---- History ----

  async appendHistory(entry: Omit<WorkflowHistoryEntry, "id" | "createdAt">): Promise<void> {
    await db.insert(workflowHistoryTable).values({
      id: randomUUID(),
      runId: entry.runId,
      eventType: entry.eventType,
      fromStatus: entry.fromStatus ?? null,
      toStatus: entry.toStatus ?? null,
      stepId: entry.stepId ?? null,
      payload: entry.payload as never,
    });
  }

  async getHistory(runId: string): Promise<WorkflowHistoryEntry[]> {
    const rows = await db
      .select()
      .from(workflowHistoryTable)
      .where(eq(workflowHistoryTable.runId, runId))
      .orderBy(workflowHistoryTable.createdAt);
    return rows.map((r) => ({
      id: r.id,
      runId: r.runId,
      eventType: r.eventType,
      fromStatus: r.fromStatus ?? undefined,
      toStatus: r.toStatus ?? undefined,
      stepId: r.stepId ?? undefined,
      payload: (r.payload as Record<string, unknown>) ?? {},
      createdAt: r.createdAt,
    }));
  }

  // ---- Row mappers ----

  private rowToDefinition(row: typeof workflowDefinitionsTable.$inferSelect): WorkflowDefinitionData {
    return {
      id: row.id,
      name: row.name,
      type: row.type as WorkflowDefinitionData["type"],
      description: row.description,
      version: row.version,
      steps: (row.steps as WorkflowDefinitionData["steps"]) ?? [],
      variables: (row.variables as Record<string, unknown>) ?? {},
      tags: (row.tags as string[]) ?? [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private rowToRun(row: typeof workflowRunsTable.$inferSelect): WorkflowRunData {
    return {
      id: row.id,
      definitionId: row.definitionId,
      projectId: row.projectId ?? undefined,
      status: row.status as WorkflowStatus,
      currentStepIndex: row.currentStepIndex,
      totalSteps: row.totalSteps,
      context: (row.context as WorkflowContext) ?? { metadata: {}, variables: {} },
      variables: (row.variables as Record<string, unknown>) ?? {},
      stepRuns: [],
      error: row.error ?? undefined,
      startedAt: row.startedAt ?? undefined,
      completedAt: row.completedAt ?? undefined,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private rowToStepRun(row: typeof workflowStepRunsTable.$inferSelect): StepRunData {
    return {
      id: row.id,
      runId: row.runId,
      stepId: row.stepId,
      stepName: row.stepName,
      stepIndex: row.stepIndex,
      stepType: row.stepType as StepRunData["stepType"],
      status: row.status as StepStatus,
      result: row.result,
      error: row.error ?? undefined,
      attempts: row.attempts,
      durationMs: row.durationMs ?? undefined,
      startedAt: row.startedAt ?? undefined,
      completedAt: row.completedAt ?? undefined,
      createdAt: row.createdAt,
    };
  }
}

export const workflowRepository = new WorkflowRepository();
