/**
 * RecommendationEngine — converts Decision Engine signals into
 * actionable, prioritized, self-contained Recommendations.
 *
 * Each recommendation must have: title, description, reason,
 * confidenceScore, priority, impact, estimatedEffort.
 */
import { v4 as uuidv4 } from "uuid";
import type {
  AIContext,
  DecisionType,
  Recommendation,
  RuleEngineResult,
  RecommendationPriority,
  ImpactLevel,
  EffortLevel,
} from "../types";
import { normalizeTitle } from "../../intelligence/utils/deduplicate-recommendations";

interface RecTemplate {
  title: string;
  description: string;
  reason: string;
  priority: RecommendationPriority;
  impact: ImpactLevel;
  estimatedEffort: EffortLevel;
  condition: (ctx: AIContext) => boolean;
  tags: string[];
}

const TEMPLATES: Record<DecisionType, RecTemplate[]> = {
  deployment: [
    {
      title: "Add a Start Command",
      description: "Define a 'start' script in package.json (e.g., 'node dist/index.js'). Most PaaS platforms require this.",
      reason: "No start command detected — deployment on PaaS platforms will fail without it.",
      priority: "critical",
      impact: "high",
      estimatedEffort: "low",
      condition: ctx => !ctx.build.startCommand,
      tags: ["deployment", "build"],
    },
    {
      title: "Commit a Dependency Lock File",
      description: "Run 'npm install', 'pnpm install', or 'yarn install' and commit the generated lock file.",
      reason: "Without a lock file, different dependency versions may be installed in production.",
      priority: "high",
      impact: "high",
      estimatedEffort: "low",
      condition: ctx => !ctx.dependencies.hasLockFile,
      tags: ["deployment", "dependencies"],
    },
    {
      title: "Create .env.example",
      description: "Document all required environment variables in a .env.example file committed to the repository.",
      reason: "Environment variables are required but not documented — deployments will miss configuration.",
      priority: "high",
      impact: "medium",
      estimatedEffort: "low",
      condition: ctx => !ctx.environment.hasExampleFile,
      tags: ["deployment", "environment"],
    },
    {
      title: "Add Dockerfile for Container Deployment",
      description: "Create a multi-stage Dockerfile to package the application for container-based deployment.",
      reason: "No Docker configuration found — container deployment (the most portable strategy) is not available.",
      priority: "medium",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => !ctx.architecture.hasDocker,
      tags: ["deployment", "docker"],
    },
    {
      title: "Remove Committed Secrets Immediately",
      description: "Audit git history for secrets, rotate all exposed credentials, and use environment variables exclusively.",
      reason: "Secrets appear to be committed to version control — this is a critical security and deployment risk.",
      priority: "critical",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.environment.committedSecrets,
      tags: ["deployment", "security"],
    },
  ],
  security: [
    {
      title: "Implement Authentication",
      description: "Add an authentication provider (JWT, OAuth 2.0, or a managed auth service like Clerk or Auth0).",
      reason: "No authentication provider detected — all application endpoints may be publicly accessible.",
      priority: "critical",
      impact: "high",
      estimatedEffort: "high",
      condition: ctx => !ctx.security.hasAuthProvider,
      tags: ["security", "auth"],
    },
    {
      title: "Remove Secrets from Version Control",
      description: "Use git-filter-repo or BFG Repo Cleaner to purge secrets from history, then rotate all credentials.",
      reason: "Secrets committed to git are permanently exposed — even private repositories can be compromised.",
      priority: "critical",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.security.secretsInCode,
      tags: ["security", "secrets"],
    },
    {
      title: "Document Environment Variables",
      description: "Create .env.example listing all required variables with placeholder values and descriptions.",
      reason: "Undocumented environment variables lead to misconfiguration and potential secret exposure.",
      priority: "medium",
      impact: "medium",
      estimatedEffort: "low",
      condition: ctx => !ctx.environment.hasDocumentation,
      tags: ["security", "environment"],
    },
    {
      title: "Audit Production Dependencies",
      description: "Run 'npm audit' or 'pnpm audit' and update packages with known vulnerabilities.",
      reason: `100+ production dependencies create a large attack surface.`,
      priority: "high",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.security.dependencyCount > 100,
      tags: ["security", "dependencies"],
    },
  ],
  architecture: [
    {
      title: "Define Project Type",
      description: "Add a clear package.json name and description, or use a framework that auto-classifies the project type.",
      reason: "Project type is unclassified — reduces accuracy of tooling recommendations.",
      priority: "low",
      impact: "medium",
      estimatedEffort: "low",
      condition: ctx => ctx.projectType === "unknown",
      tags: ["architecture"],
    },
    {
      title: "Add a Build Script",
      description: "Define a 'build' script in package.json that compiles TypeScript, bundles assets, or runs your build tool.",
      reason: "No build command detected — production builds cannot be automated.",
      priority: "high",
      impact: "high",
      estimatedEffort: "low",
      condition: ctx => !ctx.build.buildCommand,
      tags: ["architecture", "build"],
    },
    {
      title: "Pin Node.js Version",
      description: "Add 'engines': { 'node': '>=20.0.0' } to package.json and create an .nvmrc file.",
      reason: "Unpinned Node.js version can cause runtime differences between development and production.",
      priority: "medium",
      impact: "medium",
      estimatedEffort: "low",
      condition: ctx => !ctx.build.nodeVersion,
      tags: ["architecture", "build"],
    },
    {
      title: "Improve Code Structure",
      description: "Reorganize files by feature or domain. Use index files and clear module boundaries.",
      reason: `Code structure score is below 70 — indicates significant organizational debt.`,
      priority: "medium",
      impact: "medium",
      estimatedEffort: "high",
      condition: ctx => ctx.health.codeStructureScore < 70,
      tags: ["architecture", "health"],
    },
  ],
  database: [
    {
      title: "Adopt an ORM",
      description: "Integrate Drizzle ORM, Prisma, or TypeORM for type-safe database access and schema migration management.",
      reason: "No ORM detected — raw query usage increases migration risk and reduces type safety.",
      priority: "high",
      impact: "high",
      estimatedEffort: "high",
      condition: ctx => ctx.databases.length > 0 && !ctx.databases[0]?.hasORM,
      tags: ["database", "orm"],
    },
    {
      title: "Set Up Database Backups",
      description: "Configure automated daily backups with at least 7-day retention and test restore procedures.",
      reason: "Database usage detected but no backup configuration found — data loss risk.",
      priority: "high",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.databases.length > 0,
      tags: ["database", "backup"],
    },
  ],
  hosting: [
    {
      title: "Pin a Node.js Runtime Version",
      description: "Specify the Node.js version in .nvmrc and package.json engines to ensure hosting platform compatibility.",
      reason: "No Node.js version specified — hosting platforms may use an incompatible runtime.",
      priority: "medium",
      impact: "medium",
      estimatedEffort: "low",
      condition: ctx => !ctx.build.nodeVersion,
      tags: ["hosting", "build"],
    },
    {
      title: "Add Dockerfile for Portable Hosting",
      description: "Create a production Dockerfile to enable hosting on any container platform.",
      reason: "No Docker configuration — limits hosting options to PaaS platforms with git-based deployment.",
      priority: "medium",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => !ctx.architecture.hasDocker,
      tags: ["hosting", "docker"],
    },
  ],
  cost: [
    {
      title: "Implement AI Provider Response Caching",
      description: "Cache AI provider responses using Redis or in-memory TTL cache to reduce token consumption.",
      reason: "AI providers detected — uncached repeated queries can lead to unexpected cost spikes.",
      priority: "high",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.services.hasAIProviders,
      tags: ["cost", "ai", "performance"],
    },
    {
      title: "Audit and Prune Dependencies",
      description: "Use 'depcheck' or 'knip' to identify unused dependencies and remove them.",
      reason: "Large dependency count increases bundle size, build time, and CDN costs.",
      priority: "low",
      impact: "low",
      estimatedEffort: "medium",
      condition: ctx => ctx.security.dependencyCount > 80,
      tags: ["cost", "dependencies"],
    },
    {
      title: "Right-size Database Instance",
      description: "Start with the smallest database instance that meets your load requirements and scale up as needed.",
      reason: "Database detected — over-provisioning is a common unnecessary cost.",
      priority: "low",
      impact: "medium",
      estimatedEffort: "low",
      condition: ctx => ctx.databases.length > 0,
      tags: ["cost", "database"],
    },
  ],
  performance: [
    {
      title: "Implement Bundle Code Splitting",
      description: "Use dynamic imports and route-based code splitting to reduce initial bundle size.",
      reason: "Frontend project detected — large initial bundles increase load time and impact user retention.",
      priority: "medium",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.projectType === "web-app" || ctx.projectType === "fullstack",
      tags: ["performance", "frontend"],
    },
    {
      title: "Add Database Connection Pooling",
      description: "Configure a connection pool (built-in or PgBouncer) to reduce database connection overhead.",
      reason: "Database usage detected — connection overhead is a common performance bottleneck at scale.",
      priority: "medium",
      impact: "high",
      estimatedEffort: "low",
      condition: ctx => ctx.databases.length > 0,
      tags: ["performance", "database"],
    },
  ],
  scalability: [
    {
      title: "Containerize with Docker",
      description: "Add a production Dockerfile to enable horizontal scaling via container orchestration.",
      reason: "No Docker configuration — horizontal scaling requires containerization.",
      priority: "high",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => !ctx.architecture.hasDocker,
      tags: ["scalability", "docker"],
    },
    {
      title: "Externalize Session Storage",
      description: "Move session storage from in-process memory to Redis or a database to support multiple instances.",
      reason: "In-process state prevents running multiple instances — a prerequisite for horizontal scaling.",
      priority: "high",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.security.hasAuthProvider && !ctx.architecture.hasDocker,
      tags: ["scalability", "sessions"],
    },
  ],
  monitoring: [
    {
      title: "Add Structured Logging",
      description: "Integrate Pino or Winston with JSON output for searchable, queryable logs.",
      reason: "No structured logging detected — production debugging relies on unstructured console output.",
      priority: "high",
      impact: "high",
      estimatedEffort: "low",
      condition: ctx => ctx.projectType === "api" || ctx.projectType === "fullstack",
      tags: ["monitoring", "logging"],
    },
    {
      title: "Implement Health Check Endpoint",
      description: "Add GET /health that returns 200 with uptime, memory, and dependency status.",
      reason: "No health check endpoint — load balancers and orchestrators cannot verify application health.",
      priority: "high",
      impact: "medium",
      estimatedEffort: "low",
      condition: ctx => ctx.projectType === "api" || ctx.projectType === "fullstack",
      tags: ["monitoring", "health"],
    },
    {
      title: "Integrate Error Tracking",
      description: "Add Sentry or similar error tracking with environment-specific DSN via environment variable.",
      reason: "Server project without error tracking is blind to production failures.",
      priority: "high",
      impact: "high",
      estimatedEffort: "low",
      condition: ctx => ctx.projectType === "api" || ctx.projectType === "fullstack" || ctx.projectType === "web-app",
      tags: ["monitoring", "errors"],
    },
  ],
  migration: [
    {
      title: "Adopt Migration Tooling",
      description: "Use your ORM's migration CLI or Flyway/Liquibase for versioned, reversible schema changes.",
      reason: "No ORM or migration tooling detected — manual schema changes risk data loss.",
      priority: "high",
      impact: "high",
      estimatedEffort: "high",
      condition: ctx => ctx.databases.length > 0 && !ctx.databases[0]?.hasORM,
      tags: ["migration", "database"],
    },
    {
      title: "Create Migration Runbook",
      description: "Document step-by-step migration procedures including rollback instructions for each major change.",
      reason: "No migration documentation found — incidents during migration have no recovery playbook.",
      priority: "medium",
      impact: "high",
      estimatedEffort: "medium",
      condition: ctx => ctx.databases.length > 0,
      tags: ["migration", "documentation"],
    },
  ],
};

export class RecommendationEngine {
  generate(ctx: AIContext, decisionType: DecisionType, ruleResult: RuleEngineResult): Recommendation[] {
    const templates = TEMPLATES[decisionType] ?? [];
    const contextConfidence = ruleResult.confidence;

    // Build a set of normalised titles already present in the intelligence
    // report so we can skip templates that would duplicate that advice.
    const existingKeys = new Set<string>(
      (ctx.existingRecommendationTitles ?? []).map(t => normalizeTitle(t)),
    );

    return templates
      .filter(t => t.condition(ctx))
      .filter(t => !existingKeys.has(normalizeTitle(t.title)))
      .map(t => ({
        id: uuidv4(),
        title: t.title,
        description: t.description,
        reason: t.reason,
        confidenceScore: Math.min(1, contextConfidence + 0.1 * (t.priority === "critical" ? 1 : t.priority === "high" ? 0.8 : 0.5)),
        priority: t.priority,
        impact: t.impact,
        estimatedEffort: t.estimatedEffort,
        decisionType,
        tags: t.tags,
      }));
  }
}

export const recommendationEngine = new RecommendationEngine();
