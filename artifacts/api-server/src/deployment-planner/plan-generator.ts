/**
 * M-012A.1 — Deployment Plan Generator
 *
 * Produces a StructuredDeploymentPlan by consuming existing analysis results:
 *   - AIContext      (Intelligence + Knowledge Graph + Decision Engine)
 *   - ReadinessReport (Deployment Readiness / Smart Questions)
 *   - RecommendationEngine (Provider Intelligence)
 *
 * Never re-analyzes the repository. Never invents values — uses "UNKNOWN"
 * for anything that cannot be detected from the existing analysis.
 */
import { randomUUID } from "crypto";
import { AIContext } from "../ai-engine/types";
import { recommendationEngine } from "./recommendation-engine";
import {
  AnswerMap,
  StructuredDeploymentPlan,
  StructuredFrontend,
  StructuredBackend,
  StructuredDatabase,
  StructuredEnvironment,
  StructuredSequenceStep,
  StructuredProviderRecommendations,
  StructuredProviderOption,
  StructuredSummary,
  StructuredMissingField,
  DetectedOrUnknown,
} from "./types";

// ─── Constants ────────────────────────────────────────────────────────────────

const UNKNOWN: DetectedOrUnknown = "UNKNOWN";

// Map detected framework name → default build output directory
const OUTPUT_DIR_MAP: Record<string, string> = {
  next: ".next",
  nuxt: ".output",
  vite: "dist",
  react: "build",
  angular: "dist",
  svelte: "build",
  astro: "dist",
  remix: "build",
  gatsby: "public",
};

// Dependency name substring → migration tool label
const MIGRATION_TOOL_MAP: [string, string][] = [
  ["prisma", "Prisma Migrate"],
  ["drizzle-kit", "Drizzle Kit"],
  ["drizzle-orm", "Drizzle Kit"],
  ["typeorm", "TypeORM Migrations"],
  ["sequelize-cli", "Sequelize CLI"],
  ["sequelize", "Sequelize Migrations"],
  ["knex", "Knex Migrations"],
  ["alembic", "Alembic"],
  ["flyway", "Flyway"],
  ["liquibase", "Liquibase"],
  ["django", "Django Migrations"],
  ["migrate", "node-migrate"],
  ["db-migrate", "db-migrate"],
];

// ─── Plan Generator ───────────────────────────────────────────────────────────

export class PlanGenerator {
  generate(
    projectId: string,
    ctx: AIContext,
    answers: AnswerMap,
    readinessScore: number,
    missingEnvVars: string[],
  ): StructuredDeploymentPlan {
    const frontend = this.buildFrontend(ctx);
    const backend = this.buildBackend(ctx);
    const database = this.buildDatabase(ctx);
    const environment = this.buildEnvironment(ctx, missingEnvVars);
    const providerRecs = this.buildProviderRecommendations(ctx, answers);
    const sequence = this.buildSequence(frontend, backend, database, environment);
    const { confidence, missingFields } = this.computeConfidenceAndMissing(ctx, readinessScore);
    const summary = this.buildSummary(ctx, frontend, backend, database, providerRecs);

    return {
      id: randomUUID(),
      projectId,
      project: {
        name: ctx.projectName ?? "Unknown Project",
        type: ctx.architecture?.projectType ?? ctx.projectType ?? "unknown",
        packageManager: ctx.build?.packageManager ?? UNKNOWN,
      },
      frontend,
      backend,
      database,
      environment,
      deploymentSequence: sequence,
      providerRecommendations: providerRecs,
      confidence,
      missingFields,
      summary,
      generatedAt: new Date().toISOString(),
    };
  }

  // ─── Frontend ───────────────────────────────────────────────────────────────

  private buildFrontend(ctx: AIContext): StructuredFrontend {
    const fw = ctx.frameworks?.find(
      (f) => f.category === "frontend" || f.category === "fullstack",
    );
    const fwName = fw?.name ?? null;

    // Step 1: use intelligence-detected outputDirectory (most accurate)
    // Step 2: fall back to framework name map
    // Step 3: UNKNOWN
    let outputDirectory: DetectedOrUnknown;
    if (ctx.build?.outputDirectory) {
      outputDirectory = ctx.build.outputDirectory;
    } else if (fwName) {
      outputDirectory =
        Object.entries(OUTPUT_DIR_MAP).find(([k]) =>
          fwName.toLowerCase().includes(k),
        )?.[1] ?? UNKNOWN;
    } else {
      outputDirectory = UNKNOWN;
    }

    return {
      framework: fwName ?? UNKNOWN,
      packageManager: ctx.build?.packageManager ?? UNKNOWN,
      buildCommand: ctx.build?.buildCommand ?? UNKNOWN,
      outputDirectory,
    };
  }

  // ─── Backend ────────────────────────────────────────────────────────────────

  private buildBackend(ctx: AIContext): StructuredBackend {
    const fw = ctx.frameworks?.find(
      (f) => f.category === "backend" || f.category === "fullstack",
    );

    // Runtime = primary language
    const lang = ctx.languages?.[0]?.name ?? null;
    const runtime: DetectedOrUnknown = lang
      ? this.normalizeRuntime(lang)
      : UNKNOWN;

    // Port: look for PORT in required env vars, fall back to common defaults
    const envVars = [
      ...(ctx.environment?.required ?? []),
      ...(ctx.environment?.optional ?? []),
    ];
    const hasPortVar = envVars.some((v) => v.toUpperCase() === "PORT");
    const port: DetectedOrUnknown = hasPortVar ? "PORT (env)" : UNKNOWN;

    return {
      runtime,
      framework: fw?.name ?? UNKNOWN,
      startCommand: ctx.build?.startCommand ?? UNKNOWN,
      port,
    };
  }

  // ─── Database ───────────────────────────────────────────────────────────────

  private buildDatabase(ctx: AIContext): StructuredDatabase {
    const db = ctx.databases?.[0] ?? null;
    if (!db) {
      return { provider: UNKNOWN, orm: UNKNOWN, migrationTool: UNKNOWN };
    }

    const allDeps = [
      ...(ctx.dependencies?.production ?? []),
      ...(ctx.dependencies?.development ?? []),
    ];
    const depNames = allDeps.map((d) => (d.name ?? "").toLowerCase());

    const migrationTool: DetectedOrUnknown =
      MIGRATION_TOOL_MAP.find(([substr]) =>
        depNames.some((d) => d.includes(substr)),
      )?.[1] ?? UNKNOWN;

    return {
      provider: db.name ?? UNKNOWN,
      orm: db.hasORM ? (db.ormName ?? UNKNOWN) : "None",
      migrationTool,
    };
  }

  // ─── Environment ────────────────────────────────────────────────────────────

  private buildEnvironment(
    ctx: AIContext,
    missingEnvVars: string[],
  ): StructuredEnvironment {
    return {
      detected: ctx.environment?.required ?? [],
      missing: missingEnvVars,
    };
  }

  // ─── Provider Recommendations ───────────────────────────────────────────────

  private buildProviderRecommendations(
    ctx: AIContext,
    answers: AnswerMap,
  ): StructuredProviderRecommendations {
    // Reuse existing recommendation engine — filter to the three roles M-012A.1 cares about
    const recs = recommendationEngine.generate(ctx, answers);

    const frontendRec = recs.find((r) => r.role === "frontend")!;
    const backendRec = recs.find((r) => r.role === "backend")!;
    const dbRec = recs.find((r) => r.role === "database") ?? null;

    const toOption = (rec: (typeof recs)[0]): StructuredProviderOption => ({
      recommended: rec.providerName,
      alternatives: rec.alternatives.map((a) => a.name),
      reason: rec.reason,
    });

    return {
      frontend: toOption(frontendRec),
      backend: toOption(backendRec),
      database: dbRec ? toOption(dbRec) : null,
    };
  }

  // ─── Deployment Sequence ────────────────────────────────────────────────────

  private buildSequence(
    frontend: StructuredFrontend,
    backend: StructuredBackend,
    database: StructuredDatabase,
    environment: StructuredEnvironment,
  ): StructuredSequenceStep[] {
    const steps: StructuredSequenceStep[] = [];
    let order = 1;

    steps.push({ order: order++, title: "Validate Environment Variables" });

    if (database.provider !== UNKNOWN) {
      steps.push({ order: order++, title: "Provision Database" });
    }

    if (frontend.buildCommand !== UNKNOWN) {
      steps.push({ order: order++, title: "Build Frontend" });
    }

    if (frontend.framework !== UNKNOWN) {
      steps.push({ order: order++, title: "Deploy Frontend" });
    }

    if (backend.framework !== UNKNOWN || backend.runtime !== UNKNOWN) {
      steps.push({ order: order++, title: "Deploy Backend" });
    }

    if (database.migrationTool !== UNKNOWN && database.migrationTool !== "None") {
      steps.push({ order: order++, title: "Run Database Migrations" });
    }

    steps.push({ order: order++, title: "Health Check" });

    return steps;
  }

  // ─── Summary ────────────────────────────────────────────────────────────────

  private buildSummary(
    ctx: AIContext,
    frontend: StructuredFrontend,
    backend: StructuredBackend,
    database: StructuredDatabase,
    providerRecs: StructuredProviderRecommendations,
  ): StructuredSummary {
    const projectType =
      ctx.architecture?.isMonorepo
        ? "Monorepo"
        : (ctx.architecture?.projectType ?? ctx.projectType ?? "Unknown");

    const dbTarget = providerRecs.database
      ? `${database.provider !== UNKNOWN && database.provider !== providerRecs.database.recommended
          ? "Existing " + database.provider
          : providerRecs.database.recommended}`
      : null;

    return {
      projectType,
      frontend: frontend.framework !== UNKNOWN ? frontend.framework : "None detected",
      backend: backend.framework !== UNKNOWN ? backend.framework : (backend.runtime !== UNKNOWN ? backend.runtime : "None detected"),
      database: database.provider !== UNKNOWN ? database.provider : "None detected",
      packageManager: ctx.build?.packageManager ?? "npm",
      deploymentTargets: {
        frontend: providerRecs.frontend.recommended,
        backend: providerRecs.backend.recommended,
        database: dbTarget,
      },
    };
  }

  // ─── Confidence ─────────────────────────────────────────────────────────────

  private computeConfidenceAndMissing(
    ctx: AIContext,
    readinessScore: number,
  ): { confidence: number; missingFields: StructuredMissingField[] } {
    const missingFields: StructuredMissingField[] = [];

    const hasFrontend = ctx.frameworks?.some(
      (f) => f.category === "frontend" || f.category === "fullstack",
    ) ?? false;
    const hasBackend = ctx.frameworks?.some(
      (f) => f.category === "backend" || f.category === "fullstack",
    ) ?? false;
    const hasDatabase = (ctx.databases?.length ?? 0) > 0;
    const hasBuildCmd = Boolean(ctx.build?.buildCommand);
    const hasStartCmd = Boolean(ctx.build?.startCommand);
    const hasPkgMgr = Boolean(ctx.build?.packageManager);
    const hasOutputDir = Boolean(ctx.build?.outputDirectory);

    if (!hasFrontend && !hasBackend) {
      missingFields.push({
        field: "framework",
        reason: "No framework detected — upload source files or link your repository for better detection",
      });
    }
    if (!hasBuildCmd) {
      missingFields.push({
        field: "buildCommand",
        reason: "No build command found — add a 'build' script to package.json",
      });
    }
    if (!hasOutputDir) {
      missingFields.push({
        field: "outputDirectory",
        reason: "Output directory unknown — set outDir in vite.config.ts or use a recognised framework",
      });
    }
    if (!hasPkgMgr) {
      missingFields.push({
        field: "packageManager",
        reason: "No package manager detected — commit package-lock.json, pnpm-lock.yaml, or yarn.lock",
      });
    }
    if (!hasDatabase) {
      missingFields.push({
        field: "database",
        reason: "No database detected — answer the database question or add a database dependency",
      });
    }

    // Completeness of detected fields boosts confidence
    const fieldScores = [
      hasFrontend ? 10 : 0,
      hasBackend ? 10 : 0,
      hasDatabase ? 10 : 0,
      hasBuildCmd ? 5 : 0,
      hasStartCmd ? 5 : 0,
      hasPkgMgr ? 5 : 0,
    ].reduce((a, b) => a + b, 0);

    // Combine readiness score (weight 0.6) + field completeness (weight 0.4, max 45 → scaled to 40)
    const fieldContrib = Math.min(40, Math.round((fieldScores / 45) * 40));
    const confidence = Math.min(100, Math.max(0, Math.round(readinessScore * 0.6) + fieldContrib));

    return { confidence, missingFields };
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  private normalizeRuntime(lang: string): string {
    const l = lang.toLowerCase();
    if (l.includes("javascript") || l.includes("typescript")) return "Node.js";
    if (l.includes("python")) return "Python";
    if (l.includes("go")) return "Go";
    if (l.includes("ruby")) return "Ruby";
    if (l.includes("java")) return "Java";
    if (l.includes("rust")) return "Rust";
    if (l.includes("php")) return "PHP";
    if (l.includes("c#") || l.includes("csharp") || l.includes("dotnet")) return ".NET";
    return lang;
  }
}

export const planGenerator = new PlanGenerator();
