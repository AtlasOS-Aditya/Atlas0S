import { randomUUID } from "crypto";
import { db } from "@workspace/db";
import { deploymentPlansTable, deploymentPlanHistoryTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { DeploymentPlan, DeploymentPlanHistoryItem } from "./types";

// ─── Deployment Plan Repository ───────────────────────────────────────────────

export class DeploymentPlanRepository {
  // ─── Plans ────────────────────────────────────────────────────────────────────

  async savePlan(plan: DeploymentPlan): Promise<DeploymentPlan> {
    const existing = await db
      .select()
      .from(deploymentPlansTable)
      .where(eq(deploymentPlansTable.id, plan.id))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(deploymentPlansTable)
        .set({
          status: plan.status,
          overallConfidence: plan.overallConfidence,
          readinessScore: plan.readinessScore,
          projectSummary: plan.projectSummary,
          recommendations: plan.recommendations,
          steps: plan.steps,
          envVars: plan.envVars,
          costEstimate: plan.costEstimate,
          risks: plan.risks,
          updatedAt: new Date(),
        })
        .where(eq(deploymentPlansTable.id, plan.id));
    } else {
      await db.insert(deploymentPlansTable).values({
        id: plan.id,
        projectId: plan.projectId,
        status: plan.status,
        overallConfidence: plan.overallConfidence,
        readinessScore: plan.readinessScore,
        projectSummary: plan.projectSummary,
        recommendations: plan.recommendations as any,
        steps: plan.steps as any,
        envVars: plan.envVars as any,
        costEstimate: plan.costEstimate as any,
        risks: plan.risks as any,
        generatedAt: new Date(plan.generatedAt),
        updatedAt: new Date(plan.updatedAt),
      });
    }

    return plan;
  }

  async getLatestPlan(projectId: string): Promise<DeploymentPlan | null> {
    const rows = await db
      .select()
      .from(deploymentPlansTable)
      .where(eq(deploymentPlansTable.projectId, projectId))
      .orderBy(desc(deploymentPlansTable.generatedAt))
      .limit(1);

    if (rows.length === 0) return null;
    return this.rowToPlan(rows[0]!);
  }

  async getPlanById(planId: string): Promise<DeploymentPlan | null> {
    const rows = await db
      .select()
      .from(deploymentPlansTable)
      .where(eq(deploymentPlansTable.id, planId))
      .limit(1);

    if (rows.length === 0) return null;
    return this.rowToPlan(rows[0]!);
  }

  async listPlans(projectId: string): Promise<DeploymentPlan[]> {
    const rows = await db
      .select()
      .from(deploymentPlansTable)
      .where(eq(deploymentPlansTable.projectId, projectId))
      .orderBy(desc(deploymentPlansTable.generatedAt));

    return rows.map((r) => this.rowToPlan(r));
  }

  async markExported(planId: string): Promise<void> {
    await db
      .update(deploymentPlansTable)
      .set({ status: "exported", updatedAt: new Date() })
      .where(eq(deploymentPlansTable.id, planId));
  }

  // ─── History ─────────────────────────────────────────────────────────────────

  async recordHistory(
    projectId: string,
    planId: string,
    action: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    await db.insert(deploymentPlanHistoryTable).values({
      id: randomUUID(),
      projectId,
      planId,
      action,
      metadata: metadata as any,
      createdAt: new Date(),
    });
  }

  async getHistory(projectId: string): Promise<DeploymentPlanHistoryItem[]> {
    const rows = await db
      .select()
      .from(deploymentPlanHistoryTable)
      .where(eq(deploymentPlanHistoryTable.projectId, projectId))
      .orderBy(desc(deploymentPlanHistoryTable.createdAt));

    return rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      planId: r.planId,
      action: r.action,
      createdAt: r.createdAt.toISOString(),
      metadata: (r.metadata as Record<string, unknown>) ?? undefined,
    }));
  }

  // ─── Row Mapping ──────────────────────────────────────────────────────────────

  private rowToPlan(row: typeof deploymentPlansTable.$inferSelect): DeploymentPlan {
    return {
      id: row.id,
      projectId: row.projectId,
      status: row.status as "draft" | "ready" | "exported",
      overallConfidence: row.overallConfidence,
      readinessScore: row.readinessScore,
      projectSummary: row.projectSummary as DeploymentPlan["projectSummary"],
      recommendations: (row.recommendations as DeploymentPlan["recommendations"]) ?? [],
      steps: (row.steps as DeploymentPlan["steps"]) ?? [],
      envVars: (row.envVars as DeploymentPlan["envVars"]) ?? [],
      costEstimate: row.costEstimate as DeploymentPlan["costEstimate"],
      risks: (row.risks as DeploymentPlan["risks"]) ?? [],
      generatedAt: row.generatedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

export const deploymentPlanRepository = new DeploymentPlanRepository();
