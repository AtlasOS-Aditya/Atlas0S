import { randomUUID } from "crypto";
import { logger } from "../lib/logger";
import { aiEngineService } from "../ai-engine/ai-engine-service";
import { deploymentReadinessService } from "../deployment-readiness/deployment-readiness-service";
import { recommendationEngine } from "./recommendation-engine";
import { stepBuilder } from "./step-builder";
import { riskAnalyzer } from "./risk-analyzer";
import { costEstimator } from "./cost-estimator";
import { envVarAnalyzer } from "./env-var-analyzer";
import { planExporter } from "./plan-exporter";
import { planGenerator } from "./plan-generator";
import { smartQuestionsEngine, SmartQuestion } from "./smart-questions-engine";
import { deploymentPlanRepository } from "./deployment-plan-repository";
import {
  DeploymentPlan,
  DeploymentPlanHistoryItem,
  ProjectSummary,
  ReadinessStatus,
  AnswerMap,
  StructuredDeploymentPlan,
} from "./types";
import { AIContext } from "../ai-engine/types";

// ─── Deployment Plan Service ──────────────────────────────────────────────────

export class DeploymentPlanService {
  // ─── Generate ─────────────────────────────────────────────────────────────────

  async generate(projectId: string): Promise<DeploymentPlan> {
    logger.info({ projectId }, "Generating deployment plan");

    // 1. Get AI context
    const ctx = await this.getAIContext(projectId);

    // 2. Get readiness answers (from M8 smart questions)
    const answers = await this.getAnswers(projectId);

    // 3. Get readiness score
    const readinessScore = await this.getReadinessScore(projectId);

    // 4. Build each section
    const recommendations = recommendationEngine.generate(ctx, answers);
    const steps = stepBuilder.build(ctx, recommendations, answers);
    const risks = riskAnalyzer.analyze(ctx, answers, readinessScore);
    const costEstimate = costEstimator.estimate(recommendations);
    const envVars = envVarAnalyzer.analyze(ctx, recommendations);
    const projectSummary = this.buildProjectSummary(ctx, answers, readinessScore);

    // 5. Compute overall confidence
    const overallConfidence = this.computeConfidence(readinessScore, recommendations);

    // 6. Determine status
    const status = readinessScore >= 100 ? "ready" : "draft";

    const now = new Date().toISOString();
    const plan: DeploymentPlan = {
      id: randomUUID(),
      projectId,
      status,
      overallConfidence,
      readinessScore,
      projectSummary,
      recommendations,
      steps,
      envVars,
      costEstimate,
      risks,
      generatedAt: now,
      updatedAt: now,
    };

    // 7. Persist
    await deploymentPlanRepository.savePlan(plan);
    await deploymentPlanRepository.recordHistory(projectId, plan.id, "generated", {
      overallConfidence,
      readinessScore,
      recommendationCount: recommendations.length,
      riskCount: risks.length,
    });

    logger.info({ projectId, planId: plan.id, overallConfidence }, "Deployment plan generated");
    return plan;
  }

  // ─── Retrieve ─────────────────────────────────────────────────────────────────

  async getLatestPlan(projectId: string): Promise<DeploymentPlan | null> {
    return deploymentPlanRepository.getLatestPlan(projectId);
  }

  async getPlanById(planId: string): Promise<DeploymentPlan | null> {
    return deploymentPlanRepository.getPlanById(planId);
  }

  async listPlans(projectId: string): Promise<DeploymentPlan[]> {
    return deploymentPlanRepository.listPlans(projectId);
  }

  async getHistory(projectId: string): Promise<DeploymentPlanHistoryItem[]> {
    return deploymentPlanRepository.getHistory(projectId);
  }

  // ─── M-012A.3 Smart Questions ─────────────────────────────────────────────────

  async getSmartQuestions(projectId: string): Promise<SmartQuestion[]> {
    logger.info({ projectId }, "Deriving smart questions from structured plan");
    const plan = await this.generateStructured(projectId);
    return smartQuestionsEngine.derive(plan);
  }

  // ─── M-012A.1 Structured Plan ────────────────────────────────────────────────

  async generateStructured(projectId: string): Promise<StructuredDeploymentPlan> {
    logger.info({ projectId }, "Generating structured deployment plan (M-012A.1)");

    const ctx = await this.getAIContext(projectId);
    const answers = await this.getAnswers(projectId);
    const readinessScore = await this.getReadinessScore(projectId);
    const missingEnvVars = await this.getMissingEnvVars(projectId, ctx);

    const plan = planGenerator.generate(projectId, ctx, answers, readinessScore, missingEnvVars);

    logger.info({ projectId, planId: plan.id, confidence: plan.confidence }, "Structured deployment plan generated");
    return plan;
  }

  // ─── Export ───────────────────────────────────────────────────────────────────

  async exportPlan(planId: string, format: "json" | "markdown"): Promise<{ content: string; mimeType: string; filename: string }> {
    const plan = await deploymentPlanRepository.getPlanById(planId);
    if (!plan) throw new Error(`Plan ${planId} not found`);

    await deploymentPlanRepository.markExported(planId);
    await deploymentPlanRepository.recordHistory(plan.projectId, planId, "exported", { format });

    if (format === "json") {
      return {
        content: planExporter.toJSON(plan),
        mimeType: "application/json",
        filename: `deployment-plan-${planId.slice(0, 8)}.json`,
      };
    }

    return {
      content: planExporter.toMarkdown(plan),
      mimeType: "text/markdown",
      filename: `deployment-plan-${planId.slice(0, 8)}.md`,
    };
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────────

  private async getAIContext(projectId: string): Promise<AIContext> {
    try {
      const ctx = await aiEngineService.getContext(projectId);
      if (ctx) return ctx;
    } catch {
      // fall through to empty context
    }

    // Return a minimal context if none exists yet
    return {
      id: "empty",
      projectId,
      projectName: "Unknown Project",
      version: 0,
      builtAt: new Date().toISOString(),
      intelligenceId: null,
      graphId: null,
      projectType: "unknown",
      languages: [],
      frameworks: [],
      databases: [],
      dependencies: { production: [], development: [], total: 0, hasLockFile: false },
      environment: { required: [], optional: [], hasDocumentation: false, hasExampleFile: false, committedSecrets: false },
      build: { buildCommand: null, startCommand: null, devCommand: null, installCommand: null, nodeVersion: null, packageManager: null, outputDirectory: null },
      security: { hasAuthProvider: false, authProviders: [], hasEnvSecrets: false, secretsInCode: false, dependencyCount: 0, devDependencyCount: 0 },
      architecture: { projectType: "unknown", isMonorepo: false, monorepoTool: null, primaryApp: null, hasDocker: false, configFiles: [], buildFiles: [], lockFiles: [] },
      health: { overallScore: 0, grade: "F", architectureScore: 0, codeStructureScore: 0, dependencyScore: 0, securityScore: 0, deploymentReadiness: 0 },
      services: { storage: [], aiProviders: [], hasStorage: false, hasAIProviders: false },
      nodeCount: null,
      relationshipCount: null,
      issues: [],
      existingRecommendationTitles: [],
      isValid: false,
      validationErrors: ["No AI context available — run intelligence analysis first"],
      completenessScore: 0,
    } satisfies AIContext;
  }

  private async getAnswers(projectId: string): Promise<AnswerMap> {
    try {
      const result = await deploymentReadinessService.analyze(projectId);
      const questions = result.questions ?? [];
      const answers: AnswerMap = {};
      for (const q of questions) {
        if (q.answered && q.answer) {
          answers[q.category] = q.answer;
        }
      }
      return answers;
    } catch {
      return {};
    }
  }

  private async getReadinessScore(projectId: string): Promise<number> {
    try {
      const result = await deploymentReadinessService.analyze(projectId);
      return result.report.overallScore ?? 0;
    } catch {
      return 0;
    }
  }

  private buildProjectSummary(ctx: AIContext, _answers: AnswerMap, readinessScore: number): ProjectSummary {
    const frameworks = ctx.frameworks ?? [];
    const databases = ctx.databases ?? [];

    const frontendFw = frameworks.find((f) =>
      ["react", "next", "vue", "angular", "svelte", "nuxt"].some((k) =>
        f.name?.toLowerCase().includes(k)
      )
    );
    const backendFw = frameworks.find((f) =>
      ["express", "fastapi", "django", "rails", "spring", "gin", "fiber", "nest"].some((k) =>
        f.name?.toLowerCase().includes(k)
      )
    );

    let readinessStatus: ReadinessStatus = "not-ready";
    if (readinessScore >= 100) readinessStatus = "ready";
    else if (readinessScore >= 60) readinessStatus = "almost";

    const missingSecrets: string[] = [];
    if (ctx.environment?.committedSecrets) missingSecrets.push("secrets committed to repo");
    if (ctx.security?.secretsInCode) missingSecrets.push("hardcoded secrets in code");

    return {
      name: ctx.projectName ?? "Unknown Project",
      detectedFrameworks: frameworks.map((f) => f.name ?? "").filter(Boolean),
      frontend: frontendFw?.name ?? null,
      backend: backendFw?.name ?? null,
      database: databases[0]?.name ?? null,
      orm: databases[0]?.ormName ?? null,
      packageManager: ctx.build?.packageManager ?? "npm",
      envVarsDetected: ctx.environment?.required ?? [],
      missingSecrets,
      readinessScore,
      readinessStatus,
    };
  }

  private async getMissingEnvVars(projectId: string, ctx: AIContext): Promise<string[]> {
    try {
      const result = await deploymentReadinessService.analyze(projectId);
      // Questions whose category is "env_vars" or that are unanswered signal missing vars
      const missing = (result.questions ?? [])
        .filter((q) => !q.answered && q.category === "environment")
        .map((q) => q.question ?? "")
        .filter(Boolean);
      if (missing.length > 0) return missing;
      // Fall back to committed-secrets flag from context
      if (ctx.environment?.committedSecrets) return ["Secrets detected in repository"];
      return [];
    } catch {
      return [];
    }
  }

  private computeConfidence(readinessScore: number, recommendations: { confidenceScore: number }[]): number {
    const avgRecommendationConfidence =
      recommendations.length > 0
        ? recommendations.reduce((sum, r) => sum + r.confidenceScore, 0) / recommendations.length
        : 0;

    const confidence = Math.round(readinessScore * 0.5 + avgRecommendationConfidence * 0.5);
    return Math.min(100, Math.max(0, confidence));
  }
}

export const deploymentPlanService = new DeploymentPlanService();
