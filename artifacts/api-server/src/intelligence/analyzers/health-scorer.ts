/**
 * Health Scorer
 * Produces 0–100 scores for several dimensions and a letter grade.
 */
import type {
  DetectionContext,
  HealthResult,
  HealthGrade,
  IntelligenceReport,
  Issue,
  Recommendation,
} from "../types";

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function letterGrade(score: number): HealthGrade {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 45) return "D";
  return "F";
}

export function scoreHealth(
  ctx: DetectionContext,
  report: Pick<IntelligenceReport, "scan" | "stack" | "build" | "dependencies" | "monorepo" | "environment">,
): { health: HealthResult; issues: Issue[]; recommendations: Recommendation[] } {
  const issues: Issue[] = [];
  const recommendations: Recommendation[] = [];

  // ── Architecture score ──────────────────────────────────────────────────────
  let archScore = 50;
  const hasReadmeForScore =
    ctx.fileNames.has("README.md") ||
    ctx.fileNames.has("readme.md") ||
    ctx.fileNames.has("README.txt") ||
    ctx.fileNames.has("replit.md");
  if (hasReadmeForScore) archScore += 15;
  if (ctx.fileNames.has("package.json")) archScore += 10;
  if (ctx.fileNames.has(".gitignore")) archScore += 10;
  if (ctx.fileNames.has("tsconfig.json")) archScore += 10;
  if (report.scan.configFiles.length > 2) archScore += 5;

  // Accept any common README variant, including replit.md (BUG-006 fix)
  const hasReadme =
    ctx.fileNames.has("README.md") ||
    ctx.fileNames.has("readme.md") ||
    ctx.fileNames.has("README.txt") ||
    ctx.fileNames.has("replit.md");
  if (!hasReadme) {
    issues.push({ severity: "warning", title: "Missing README", description: "No README.md found. Documentation helps maintainability." });
    recommendations.push({ priority: "medium", title: "Add README.md", description: "Describe project purpose, setup, and usage." });
  }

  // ── Code structure score ────────────────────────────────────────────────────
  let codeScore = 50;
  const { fileCount, folderCount } = report.scan;
  if (folderCount > 3) codeScore += 15; // has folder structure
  if (fileCount > 5) codeScore += 10;
  const srcDir = ctx.files.some(f => f.isDirectory && (f.name === "src" || f.name === "app"));
  if (srcDir) codeScore += 15;
  // Penalise files at root that should be elsewhere
  const rootFiles = ctx.files.filter(f => !f.isDirectory && f.depth === 1).length;
  if (rootFiles > 15) { codeScore -= 10; issues.push({ severity: "info", title: "Many root-level files", description: `${rootFiles} files at the project root. Consider organising into subdirectories.` }); }

  // ── Dependency score ────────────────────────────────────────────────────────
  let depScore = 50;
  if (report.dependencies.hasLockFile) { depScore += 30; } else {
    issues.push({ severity: "critical", title: "No lockfile", description: "No lockfile found (package-lock.json, pnpm-lock.yaml, yarn.lock). Reproducible installs require a lockfile." });
    recommendations.push({ priority: "high", title: "Commit your lockfile", description: "Run your package manager to generate a lockfile and commit it." });
  }
  if (report.dependencies.total < 150) depScore += 20;
  else if (report.dependencies.total > 300) {
    depScore -= 10;
    issues.push({ severity: "info", title: "Large dependency tree", description: `${report.dependencies.total} dependencies. Review for unused packages.` });
  }

  // ── Security score ──────────────────────────────────────────────────────────
  let secScore = 60;
  if (report.environment.hasEnvExample) { secScore += 20; } else {
    issues.push({ severity: "warning", title: "Missing .env.example", description: "No .env.example found. New contributors won't know which variables are required." });
    recommendations.push({ priority: "high", title: "Add .env.example", description: "Create a .env.example with all required environment variable keys (no values)." });
  }
  if (report.environment.hasEnvCommitted) {
    secScore -= 30;
    issues.push({ severity: "critical", title: ".env file committed", description: "A .env file was detected in the repository. This may expose secrets." });
    recommendations.push({ priority: "high", title: "Remove .env from version control", description: "Add .env to .gitignore and rotate any exposed secrets." });
  }
  if (ctx.fileNames.has(".gitignore")) secScore += 20;
  else {
    issues.push({ severity: "warning", title: "Missing .gitignore", description: "No .gitignore file found. Sensitive files may be committed accidentally." });
    recommendations.push({ priority: "high", title: "Add .gitignore", description: "Add a .gitignore appropriate for your tech stack." });
  }

  // ── Deployment readiness ────────────────────────────────────────────────────
  let deployScore = 30;
  const hasDocker = ctx.fileNames.has("Dockerfile") || ctx.fileNames.has("docker-compose.yml") || ctx.fileNames.has("docker-compose.yaml");
  if (hasDocker) deployScore += 25;
  if (report.build.buildCommand) deployScore += 20;
  if (report.build.startCommand) deployScore += 15;
  if (report.environment.hasEnvExample) deployScore += 10;
  if (!report.build.buildCommand) {
    recommendations.push({ priority: "medium", title: "Define a build script", description: "Add a `build` script to package.json for consistent builds." });
  }
  if (!hasDocker) {
    recommendations.push({ priority: "low", title: "Consider containerisation", description: "A Dockerfile makes deployment reproducible across environments." });
  }

  const overallScore = clamp(
    archScore * 0.2 +
    codeScore * 0.2 +
    depScore  * 0.2 +
    secScore  * 0.2 +
    deployScore * 0.2
  );

  return {
    health: {
      architectureScore: clamp(archScore),
      codeStructureScore: clamp(codeScore),
      dependencyScore: clamp(depScore),
      securityScore: clamp(secScore),
      deploymentReadiness: clamp(deployScore),
      overallScore,
      grade: letterGrade(overallScore),
    },
    issues,
    recommendations,
  };
}
