/**
 * Report Generator
 * Assembles the full IntelligenceReport from all detector and analyser outputs.
 */
import type { IntelligenceReport, DetectionContext, ProjectType } from "./types";
import { buildScanResult } from "./scanner/project-scanner";
import { detectFrameworks } from "./detectors/framework-detector";
import { detectLanguages } from "./detectors/language-detector";
import { detectPackageManager } from "./detectors/package-manager-detector";
import { detectDatabases } from "./detectors/database-detector";
import { detectOrms } from "./detectors/orm-detector";
import { detectAuth } from "./detectors/auth-detector";
import { detectStorage } from "./detectors/storage-detector";
import { detectAiProviders } from "./detectors/ai-provider-detector";
import { analyzeEnvironment } from "./analyzers/env-analyzer";
import { analyzeBuild } from "./analyzers/build-analyzer";
import { analyzeDependencies } from "./analyzers/dependency-analyzer";
import { analyzeMonorepo } from "./analyzers/monorepo-analyzer";
import { scoreHealth } from "./analyzers/health-scorer";
import { deduplicateRecommendations } from "./utils/deduplicate-recommendations";

function inferProjectType(ctx: DetectionContext): ProjectType {
  const frameworks = detectFrameworks(ctx).map(f => f.name);
  const mono = analyzeMonorepo(ctx);
  if (mono.isMonorepo) return "monorepo";
  const hasNext = frameworks.includes("Next.js") || frameworks.includes("Nuxt") || frameworks.includes("SvelteKit") || frameworks.includes("Remix");
  const hasFrontend = frameworks.some(f => ["React","Vue","Angular","Svelte","Astro"].includes(f));
  const hasBackend = frameworks.some(f => ["Express","NestJS","Fastify","Hono","FastAPI","Flask","Django","Laravel","Spring Boot"].includes(f));
  if (hasNext) return "fullstack";
  if (hasFrontend && hasBackend) return "fullstack";
  if (hasFrontend) return "web-app";
  if (hasBackend) return "api";
  if (ctx.fileNames.has("pubspec.yaml")) return "mobile";
  if (ctx.fileNames.has("Cargo.toml")) return "library";
  return "unknown";
}

export function generateReport(
  projectId: string,
  projectName: string,
  ctx: DetectionContext,
  startTime: number,
): IntelligenceReport {
  const scan = buildScanResult(ctx.files);
  const stack = {
    frameworks:     detectFrameworks(ctx),
    languages:      detectLanguages(ctx),
    packageManager: detectPackageManager(ctx),
    databases:      detectDatabases(ctx),
    orms:           detectOrms(ctx),
    auth:           detectAuth(ctx),
    storage:        detectStorage(ctx),
    aiProviders:    detectAiProviders(ctx),
  };
  const build        = analyzeBuild(ctx);
  const dependencies = analyzeDependencies(ctx);
  const monorepo     = analyzeMonorepo(ctx);
  const environment  = analyzeEnvironment(ctx);

  const { health, issues, recommendations: rawRecommendations } = scoreHealth(ctx, {
    scan, stack, build, dependencies, monorepo, environment,
  });
  const recommendations = deduplicateRecommendations(rawRecommendations);

  const projectType = inferProjectType(ctx);

  return {
    projectId,
    projectName,
    projectType,
    scan,
    stack,
    build,
    dependencies,
    monorepo,
    environment,
    health,
    issues,
    recommendations,
    analyzedAt: new Date().toISOString(),
    analysisDurationMs: Date.now() - startTime,
  };
}
