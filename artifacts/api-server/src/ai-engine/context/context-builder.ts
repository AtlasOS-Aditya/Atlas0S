/**
 * ContextBuilder — assembles a normalized AIContext from IntelligenceReport
 * and KnowledgeGraph. The result is provider-agnostic and complete.
 */
import { v4 as uuidv4 } from "uuid";
import { contextValidator } from "./context-validator";
import type { IntelligenceReport } from "../../intelligence/types";
import type { KnowledgeGraph } from "../../knowledge-graph/types";
import type {
  AIContext,
  AIContextFramework,
  AIContextDatabase,
  AIContextDependency,
} from "../types";
import { normalizeTitle } from "../../intelligence/utils/deduplicate-recommendations";

export class ContextBuilder {
  /**
   * Build an AIContext from intelligence + optional graph.
   * The context is immutable once built.
   */
  build(params: {
    id: string;
    projectId: string;
    version: number;
    intelligenceId: string | null;
    graphId: string | null;
    report: IntelligenceReport;
    graph: KnowledgeGraph | null;
  }): AIContext {
    const { id, projectId, version, intelligenceId, graphId, report, graph } = params;

    const frameworks = this._mapFrameworks(report);
    const databases = this._mapDatabases(report);
    const dependencies = this._mapDependencies(report);

    const partial: Omit<AIContext, "isValid" | "validationErrors" | "completenessScore"> = {
      id,
      projectId,
      projectName: report.projectName,
      version,
      builtAt: new Date().toISOString(),
      intelligenceId,
      graphId,

      projectType: report.projectType,
      languages: report.stack.languages.map(l => ({
        name: l.name,
        percentage: l.percentage,
        fileCount: l.fileCount,
      })),
      frameworks,
      databases,
      dependencies,

      environment: {
        required: report.environment.required,
        optional: report.environment.optional,
        hasDocumentation: report.environment.hasEnvExample,
        hasExampleFile: report.environment.hasEnvExample,
        committedSecrets: report.environment.hasEnvCommitted,
      },

      build: {
        buildCommand: report.build.buildCommand,
        startCommand: report.build.startCommand,
        devCommand: report.build.devCommand,
        installCommand: report.build.installCommand,
        nodeVersion: report.build.nodeVersion,
        packageManager: report.build.packageManager,
        outputDirectory: report.build.outputDirectory,
      },

      security: {
        hasAuthProvider: report.stack.auth.length > 0,
        authProviders: report.stack.auth.map(a => a.name),
        hasEnvSecrets: report.environment.hasEnvCommitted,
        secretsInCode: report.environment.hasEnvCommitted,
        dependencyCount: report.dependencies.production.length,
        devDependencyCount: report.dependencies.development.length,
      },

      architecture: {
        projectType: report.projectType,
        isMonorepo: report.monorepo.isMonorepo,
        monorepoTool: report.monorepo.tool,
        primaryApp: report.monorepo.primaryApp,
        hasDocker: report.scan.buildFiles.some(f =>
          f.toLowerCase().includes("dockerfile") || f.toLowerCase().includes("docker-compose")
        ),
        configFiles: report.scan.configFiles,
        buildFiles: report.scan.buildFiles,
        lockFiles: report.scan.lockFiles,
      },

      health: {
        overallScore: report.health.overallScore,
        grade: report.health.grade,
        architectureScore: report.health.architectureScore,
        codeStructureScore: report.health.codeStructureScore,
        dependencyScore: report.health.dependencyScore,
        securityScore: report.health.securityScore,
        deploymentReadiness: report.health.deploymentReadiness,
      },

      services: {
        storage: report.stack.storage.map(s => s.name),
        aiProviders: report.stack.aiProviders.map(a => a.name),
        hasStorage: report.stack.storage.length > 0,
        hasAIProviders: report.stack.aiProviders.length > 0,
      },

      nodeCount: graph?.nodes.length ?? null,
      relationshipCount: graph?.relationships.length ?? null,

      issues: report.issues.map(i => ({
        severity: i.severity,
        title: i.title,
        description: i.description,
      })),

      existingRecommendationTitles: report.recommendations.map(r => normalizeTitle(r.title)),
    };

    const validation = contextValidator.validate(partial);

    return {
      ...partial,
      isValid: validation.isValid,
      validationErrors: validation.errors,
      completenessScore: validation.completenessScore,
    };
  }

  // ─── Mapping helpers ────────────────────────────────────────────────────────

  private _mapFrameworks(report: IntelligenceReport): AIContextFramework[] {
    return report.stack.frameworks.map(f => {
      const name = f.name.toLowerCase();
      let category: AIContextFramework["category"] = "other";
      if (["react", "vue", "angular", "svelte", "next.js", "nuxt", "remix"].some(n => name.includes(n))) category = "frontend";
      else if (["express", "fastify", "nestjs", "koa", "hapi", "django", "flask", "rails", "spring", "laravel"].some(n => name.includes(n))) category = "backend";
      else if (["next.js", "nuxt", "remix", "sveltekit"].some(n => name.includes(n))) category = "fullstack";
      else if (["react native", "expo", "flutter"].some(n => name.includes(n))) category = "mobile";
      const evidence = (f as unknown as { evidence?: string }).evidence ?? "";
      return { name: f.name, confidence: f.confidence, category, evidence };
    });
  }

  private _mapDatabases(report: IntelligenceReport): AIContextDatabase[] {
    return report.stack.databases.map(d => ({
      name: d.name,
      confidence: d.confidence,
      hasORM: report.stack.orms.length > 0,
      ormName: report.stack.orms[0]?.name,
    }));
  }

  private _mapDependencies(report: IntelligenceReport): AIContext["dependencies"] {
    return {
      production: report.dependencies.production.map(d => ({
        name: d.name,
        version: d.version,
        type: "production" as const,
      })),
      development: report.dependencies.development.map(d => ({
        name: d.name,
        version: d.version,
        type: "development" as const,
      })),
      total: report.dependencies.total,
      hasLockFile: report.dependencies.hasLockFile,
    };
  }
}

export const contextBuilder = new ContextBuilder();
