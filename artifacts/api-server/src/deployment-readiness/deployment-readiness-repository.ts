/**
 * DeploymentReadinessRepository
 *
 * Drizzle ORM persistence for readiness reports, questions, and summaries.
 */
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import {
  readinessReports,
  deploymentQuestions,
  deploymentSummaries,
} from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";
import type { ReadinessReport, ReadinessQuestion, DeploymentSummary } from "./types";

export class DeploymentReadinessRepository {
  // ─── Reports ────────────────────────────────────────────────────────────────

  async saveReport(report: ReadinessReport): Promise<void> {
    await db
      .insert(readinessReports)
      .values({
        id:           report.id,
        projectId:    report.projectId,
        overallScore: report.overallScore,
        categories:   report.categories   as unknown as Record<string, unknown>[],
        blockers:     report.blockers     as unknown as Record<string, unknown>[],
        warnings:     report.warnings     as unknown as Record<string, unknown>[],
        improvements: report.improvements as unknown as Record<string, unknown>[],
        checklist:    report.checklist    as unknown as Record<string, unknown>[],
        generatedAt:  new Date(report.generatedAt),
        updatedAt:    new Date(),
      })
      .onConflictDoUpdate({
        target: readinessReports.id,
        set: {
          overallScore: report.overallScore,
          categories:   report.categories   as unknown as Record<string, unknown>[],
          blockers:     report.blockers     as unknown as Record<string, unknown>[],
          warnings:     report.warnings     as unknown as Record<string, unknown>[],
          improvements: report.improvements as unknown as Record<string, unknown>[],
          checklist:    report.checklist    as unknown as Record<string, unknown>[],
          updatedAt:    new Date(),
        },
      });
  }

  async findLatestReport(projectId: string): Promise<ReadinessReport | null> {
    const rows = await db
      .select()
      .from(readinessReports)
      .where(eq(readinessReports.projectId, projectId))
      .orderBy(desc(readinessReports.generatedAt))
      .limit(1);

    if (!rows.length) return null;
    return this.rowToReport(rows[0]);
  }

  private rowToReport(row: typeof readinessReports.$inferSelect): ReadinessReport {
    return {
      id:           row.id,
      projectId:    row.projectId,
      overallScore: row.overallScore,
      categories:   (row.categories   as unknown[]) as ReadinessReport["categories"],
      blockers:     (row.blockers     as unknown[]) as ReadinessReport["blockers"],
      warnings:     (row.warnings     as unknown[]) as ReadinessReport["warnings"],
      improvements: (row.improvements as unknown[]) as ReadinessReport["improvements"],
      checklist:    (row.checklist    as unknown[]) as ReadinessReport["checklist"],
      generatedAt:  row.generatedAt.toISOString(),
    };
  }

  // ─── Questions ──────────────────────────────────────────────────────────────

  async saveQuestions(questions: ReadinessQuestion[]): Promise<void> {
    if (!questions.length) return;
    for (const q of questions) {
      await db
        .insert(deploymentQuestions)
        .values({
          id:               q.id,
          projectId:        q.projectId,
          reportId:         q.reportId,
          category:         q.category,
          question:         q.question,
          reason:           q.reason,
          priority:         q.priority,
          required:         String(q.required),
          suggestedDefault: q.suggestedDefault ?? null,
          exampleAnswer:    q.exampleAnswer,
          answered:         String(q.answered),
          answer:           q.answer ?? null,
          createdAt:        new Date(q.createdAt),
        })
        .onConflictDoNothing();
    }
  }

  async findQuestionsByReport(reportId: string): Promise<ReadinessQuestion[]> {
    const rows = await db
      .select()
      .from(deploymentQuestions)
      .where(eq(deploymentQuestions.reportId, reportId))
      .orderBy(deploymentQuestions.createdAt);

    return rows.map((r: typeof deploymentQuestions.$inferSelect) => this.rowToQuestion(r));
  }

  async findQuestionsByProject(projectId: string): Promise<ReadinessQuestion[]> {
    const rows = await db
      .select()
      .from(deploymentQuestions)
      .where(eq(deploymentQuestions.projectId, projectId))
      .orderBy(desc(deploymentQuestions.createdAt));

    return rows.map((r: typeof deploymentQuestions.$inferSelect) => this.rowToQuestion(r));
  }

  async answerQuestion(questionId: string, answer: string): Promise<ReadinessQuestion | null> {
    const rows = await db
      .update(deploymentQuestions)
      .set({
        answered:   "true",
        answer,
        answeredAt: new Date(),
      })
      .where(eq(deploymentQuestions.id, questionId))
      .returning();

    if (!rows.length) return null;
    return this.rowToQuestion(rows[0]);
  }

  private rowToQuestion(row: typeof deploymentQuestions.$inferSelect): ReadinessQuestion {
    return {
      id:               row.id,
      projectId:        row.projectId,
      reportId:         row.reportId,
      category:         row.category as ReadinessQuestion["category"],
      question:         row.question,
      reason:           row.reason,
      priority:         row.priority as ReadinessQuestion["priority"],
      required:         row.required === "true",
      suggestedDefault: row.suggestedDefault ?? null,
      exampleAnswer:    row.exampleAnswer,
      answered:         row.answered === "true",
      answer:           row.answer ?? null,
      createdAt:        row.createdAt.toISOString(),
      answeredAt:       row.answeredAt?.toISOString() ?? null,
    };
  }

  // ─── Summaries ──────────────────────────────────────────────────────────────

  async saveSummary(summary: DeploymentSummary): Promise<void> {
    await db
      .insert(deploymentSummaries)
      .values({
        id:                      summary.id,
        projectId:               summary.projectId,
        reportId:                summary.reportId,
        detectedFrontend:        summary.detectedFrontend ?? null,
        detectedBackend:         summary.detectedBackend  ?? null,
        detectedDatabase:        summary.detectedDatabase ?? null,
        detectedOrm:             summary.detectedOrm      ?? null,
        detectedPackageManager:  summary.detectedPackageManager ?? null,
        recommendedHosting:      summary.recommendedHosting  ?? null,
        recommendedDatabase:     summary.recommendedDatabase ?? null,
        estimatedMonthlyCost:    summary.estimatedMonthlyCost,
        estimatedDeploymentTime: summary.estimatedDeploymentTime,
        deploymentConfidence:    summary.deploymentConfidence,
        readinessScore:          summary.readinessScore,
        generatedAt:             new Date(summary.generatedAt),
      })
      .onConflictDoNothing();
  }

  async findLatestSummary(projectId: string): Promise<DeploymentSummary | null> {
    const rows = await db
      .select()
      .from(deploymentSummaries)
      .where(eq(deploymentSummaries.projectId, projectId))
      .orderBy(desc(deploymentSummaries.generatedAt))
      .limit(1);

    if (!rows.length) return null;
    const r = rows[0];
    return {
      id:                      r.id,
      projectId:               r.projectId,
      reportId:                r.reportId,
      detectedFrontend:        r.detectedFrontend,
      detectedBackend:         r.detectedBackend,
      detectedDatabase:        r.detectedDatabase,
      detectedOrm:             r.detectedOrm,
      detectedPackageManager:  r.detectedPackageManager,
      recommendedHosting:      r.recommendedHosting,
      recommendedDatabase:     r.recommendedDatabase,
      estimatedMonthlyCost:    r.estimatedMonthlyCost,
      estimatedDeploymentTime: r.estimatedDeploymentTime,
      deploymentConfidence:    r.deploymentConfidence,
      readinessScore:          r.readinessScore,
      generatedAt:             r.generatedAt.toISOString(),
    };
  }
}

export const deploymentReadinessRepository = new DeploymentReadinessRepository();
