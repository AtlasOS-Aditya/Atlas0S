/**
 * ReadinessAnalyzer
 *
 * Calculates the overall deployment readiness score from the AI context
 * plus any already-answered questions.
 */
import { v4 as uuidv4 } from "uuid";
import type { AIContext } from "../ai-engine/types";
import type {
  ReadinessReport,
  ReadinessCategory,
  ReadinessChecklistItem,
  ChecklistSeverity,
  ChecklistStatus,
} from "./types";

interface AnswerMap { [questionId: string]: string }

function item(
  label: string,
  description: string,
  pass: boolean,
  severity: ChecklistSeverity,
  category: string,
  action: string | null = null,
): ReadinessChecklistItem {
  const status: ChecklistStatus =
    pass ? "pass" : severity === "warning" ? "warning" : severity === "critical" ? "fail" : "warning";
  return { id: uuidv4(), label, description, status, severity, category, action };
}

// ─── Category builders ────────────────────────────────────────────────────────

function buildRepositoryCategory(ctx: AIContext | null): ReadinessCategory {
  const hasFiles  = ctx ? (ctx.architecture?.configFiles?.length ?? 0) > 0 : false;
  const hasLock   = ctx ? ctx.dependencies?.hasLockFile ?? false : false;
  const hasBuild  = ctx ? !!(ctx.build?.buildCommand || ctx.build?.startCommand) : false;

  const items: ReadinessChecklistItem[] = [
    item("Project files uploaded", "Project contains source files and configuration", hasFiles, "critical", "repository",
      hasFiles ? null : "Upload your project files to continue"),
    item("Dependency lock file present", "Package-lock.json, yarn.lock, or pnpm-lock.yaml exists", hasLock, "warning", "repository",
      hasLock ? null : "Run your package manager to generate a lock file"),
    item("Build or start command detected", "A command to build or run the project was found", hasBuild, "warning", "repository",
      hasBuild ? null : "Add a build or start script to your package.json"),
  ];

  const passed = items.filter(i => i.status === "pass").length;
  const score  = Math.round((passed / items.length) * 100);
  return { name: "repository", label: "Repository", score, weight: 0.10, items };
}

function buildBuildCategory(ctx: AIContext | null): ReadinessCategory {
  const hasBuildCmd   = ctx ? !!(ctx.build?.buildCommand) : false;
  const hasStartCmd   = ctx ? !!(ctx.build?.startCommand) : false;
  const hasPkgMgr     = ctx ? !!(ctx.build?.packageManager) : false;
  const hasNodeVer    = ctx ? !!(ctx.build?.nodeVersion) : false;
  const noSecrets     = ctx ? !ctx.security?.secretsInCode : true;

  const items: ReadinessChecklistItem[] = [
    item("Build command defined", "A build command is known (e.g. npm run build)", hasBuildCmd, "critical", "build",
      hasBuildCmd ? null : "Add a 'build' script to your package.json"),
    item("Start command defined", "A start command is known (e.g. node server.js)", hasStartCmd, "warning", "build",
      hasStartCmd ? null : "Add a 'start' script to your package.json"),
    item("Package manager detected", "npm, yarn, pnpm, or bun detected", hasPkgMgr, "warning", "build", null),
    item("Runtime version specified", "Node.js version is declared (e.g. in .nvmrc or engines field)", hasNodeVer, "optional", "build",
      hasNodeVer ? null : "Add a .nvmrc file or 'engines' field to package.json"),
    item("No secrets committed to code", "No hardcoded secrets were found in source files", noSecrets, "critical", "build",
      noSecrets ? null : "Remove all hardcoded secrets and move them to environment variables"),
  ];

  const passed = items.filter(i => i.status === "pass").length;
  const score  = Math.round((passed / items.length) * 100);
  return { name: "build", label: "Build Configuration", score, weight: 0.20, items };
}

function buildEnvironmentCategory(ctx: AIContext | null): ReadinessCategory {
  const envRequired     = ctx?.environment?.required ?? [];
  const hasEnvDocs      = ctx ? ctx.environment?.hasDocumentation ?? false : false;
  const hasEnvExample   = ctx ? ctx.environment?.hasExampleFile ?? false : false;
  const envCount        = envRequired.length;
  const hasRequiredVars = envCount > 0;

  const items: ReadinessChecklistItem[] = [
    item("Required environment variables documented", "A list of required env vars is known",
      hasRequiredVars, "warning", "environment",
      hasRequiredVars ? null : "Document which environment variables your app needs"),
    item("Environment documentation present", "A README or .env.example describes env configuration",
      hasEnvDocs || hasEnvExample, "warning", "environment",
      hasEnvDocs || hasEnvExample ? null : "Create a .env.example file listing all required variables"),
    item("No committed secret files", "No .env files with real secrets are committed",
      !ctx?.environment?.committedSecrets, "critical", "environment",
      !ctx?.environment?.committedSecrets ? null : "Remove .env files from version control and add to .gitignore"),
  ];

  const passed = items.filter(i => i.status === "pass").length;
  const score  = Math.round((passed / items.length) * 100);
  return { name: "environment", label: "Environment", score, weight: 0.20, items };
}

function buildHostingCategory(
  ctx: AIContext | null,
  hostingAnswer: string | null,
): ReadinessCategory {
  const hasAnswer   = !!(hostingAnswer && hostingAnswer.trim().length > 0);
  const hasContext  = ctx ? ctx.completenessScore > 30 : false;

  const items: ReadinessChecklistItem[] = [
    item("Hosting provider selected", "A deployment target has been chosen",
      hasAnswer, "critical", "hosting",
      hasAnswer ? null : "Answer the hosting question to select a provider"),
    item("Project analyzed for hosting compatibility", "Intelligence scan has been run",
      hasContext, "warning", "hosting",
      hasContext ? null : "Run project analysis from the Projects page"),
  ];

  const passed = items.filter(i => i.status === "pass").length;
  const score  = Math.round((passed / items.length) * 100);
  return { name: "hosting", label: "Hosting", score, weight: 0.25, items };
}

function buildDatabaseCategory(
  ctx: AIContext | null,
  dbAnswer: string | null,
): ReadinessCategory {
  const detectedDbs = ctx?.databases ?? [];
  const hasDb       = detectedDbs.length > 0;
  const hasAnswer   = !!(dbAnswer && dbAnswer.trim().length > 0);
  const hasOrm      = detectedDbs.some(d => d.hasORM);
  const needsDb     = hasDb || hasAnswer;

  const items: ReadinessChecklistItem[] = [
    item("Database selected or not needed", "A database provider has been chosen or app is stateless",
      hasDb || hasAnswer, "critical", "database",
      needsDb ? null : "Answer the database question or confirm your app is stateless"),
    item("ORM or query layer detected", "An ORM, query builder, or DB client is in use",
      hasOrm || !hasDb, "optional", "database", null),
  ];

  const passed = items.filter(i => i.status === "pass").length;
  const score  = Math.round((passed / items.length) * 100);
  return { name: "database", label: "Database", score, weight: 0.15, items };
}

function buildSecurityCategory(
  ctx: AIContext | null,
  authAnswer: string | null,
): ReadinessCategory {
  const hasAuth       = ctx ? ctx.security?.hasAuthProvider ?? false : false;
  const authProviders = ctx ? ctx.security?.authProviders ?? [] : [];
  const hasEnvSecrets = ctx ? ctx.security?.hasEnvSecrets ?? false : false;
  const hasAnswered   = !!(authAnswer && authAnswer.trim().length > 0);

  // BUG-012: Auth is a product decision, not a deployment blocker.
  // Marking it "optional" keeps it in `improvements` rather than `warnings`,
  // and it does not penalise the weighted score for apps that don't need auth.
  const items: ReadinessChecklistItem[] = [
    item("Authentication configured or not required", "Auth provider found, or confirmed as public/internal app",
      hasAuth || hasAnswered, "optional", "security",
      hasAuth || hasAnswered ? null : "Answer the authentication question to confirm whether auth is needed"),
    item("Secrets managed via environment variables", "App uses env vars for secrets, not hardcoded values",
      hasEnvSecrets || !ctx, "warning", "security",
      hasEnvSecrets || !ctx ? null : "Move all secrets to environment variables"),
    item(`Auth provider: ${authProviders[0] ?? "none detected"}`,
      authProviders.length > 0 ? `Using: ${authProviders.join(", ")}` : "No auth provider detected — confirm if auth is required",
      hasAuth || hasAnswered, "optional", "security", null),
  ];

  const passed = items.filter(i => i.status === "pass").length;
  const score  = Math.round((passed / items.length) * 100);
  return { name: "security", label: "Security", score, weight: 0.10, items };
}

// ─── Main analyzer ────────────────────────────────────────────────────────────

export class ReadinessAnalyzer {
  analyze(
    reportId: string,
    projectId: string,
    ctx: AIContext | null,
    answers: AnswerMap = {},
  ): ReadinessReport {
    // Extract relevant question answers
    const hostingAnswer = Object.values(answers).find((_, i) => Object.keys(answers)[i]?.includes("hosting")) ?? null;
    const dbAnswer      = Object.values(answers).find((_, i) => Object.keys(answers)[i]?.includes("database")) ?? null;
    const authAnswer    = Object.values(answers).find((_, i) => Object.keys(answers)[i]?.includes("auth")) ?? null;

    const categories: ReadinessCategory[] = [
      buildRepositoryCategory(ctx),
      buildBuildCategory(ctx),
      buildEnvironmentCategory(ctx),
      buildHostingCategory(ctx, hostingAnswer ?? null),
      buildDatabaseCategory(ctx, dbAnswer ?? null),
      buildSecurityCategory(ctx, authAnswer ?? null),
    ];

    // Weighted score
    const overallScore = Math.round(
      categories.reduce((sum, cat) => sum + cat.score * cat.weight, 0),
    );

    // Flatten checklist
    const checklist = categories.flatMap(c => c.items);

    const blockers     = checklist.filter(i => i.severity === "critical" && i.status !== "pass");
    const warnings     = checklist.filter(i => i.severity === "warning"  && i.status !== "pass");
    const improvements = checklist.filter(i => i.severity === "optional" && i.status !== "pass");

    return {
      id:           reportId,
      projectId,
      overallScore,
      categories,
      blockers,
      warnings,
      improvements,
      checklist,
      generatedAt: new Date().toISOString(),
    };
  }
}

export const readinessAnalyzer = new ReadinessAnalyzer();
