/**
 * ExplanationEngine — generates WHY/HOW/TRADEOFFS/RISKS/ALTERNATIVES
 * for every decision. Every decision MUST have an explanation.
 * No LLM calls — purely rule-signal-driven text generation.
 */
import type { AIContext, DecisionType, Explanation, RuleEngineResult } from "../types";

const EXPLANATIONS: Record<DecisionType, (ctx: AIContext, result: RuleEngineResult) => Explanation> = {
  deployment: (ctx, result) => ({
    why: `The deployment assessment is based on ${result.matchedRules.filter(m => m.matched).length} of ${result.totalRules} deployment signals. ${ctx.build.startCommand ? "A start command is present." : "No start command was found, which is a critical gap."} ${ctx.environment.committedSecrets ? "⚠️ Secrets appear committed to code — this must be resolved before deploying." : "No committed secrets detected."}`,
    how: `To improve deployment readiness: ${[
      !ctx.build.startCommand ? "Define a start command in package.json scripts" : null,
      !ctx.dependencies.hasLockFile ? "Commit a dependency lock file (package-lock.json or pnpm-lock.yaml)" : null,
      !ctx.environment.hasExampleFile ? "Create a .env.example documenting all required environment variables" : null,
      !ctx.architecture.hasDocker ? "Consider adding a Dockerfile for container-based deployment" : null,
    ].filter(Boolean).join("; ") || "No immediate action required — deployment prerequisites are met."}`,
    tradeoffs: [
      { pro: "Container deployment (Docker) provides environment consistency", con: "Requires container orchestration expertise and infrastructure" },
      { pro: "PaaS platforms (Heroku, Render) minimize operational burden", con: "Less control over runtime environment and higher per-unit cost" },
    ],
    risks: [
      ctx.environment.committedSecrets ? "CRITICAL: Environment secrets may be committed to version control — rotate all secrets immediately" : null,
      !ctx.build.startCommand ? "Missing start command will cause deployment failures on most PaaS platforms" : null,
      !ctx.dependencies.hasLockFile ? "Without a lock file, different dependency versions may be installed in production" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Container Deployment (Docker)", description: "Package the application in a Docker image for consistent deployments across environments", tradeoffs: ["Full environment control", "Requires Docker knowledge", "Works on any container platform"] },
      { title: "PaaS Deployment (Render, Railway, Fly.io)", description: "Deploy directly from git with minimal configuration", tradeoffs: ["Zero-config deploys", "Limited runtime customization", "Cost scales with usage"] },
    ],
  }),

  security: (ctx, result) => ({
    why: `Security assessment matched ${result.signals.length} positive security signals. ${ctx.security.hasAuthProvider ? `Authentication is handled by: ${ctx.security.authProviders.join(", ")}.` : "No authentication provider detected — this is a significant risk for non-public APIs."} ${ctx.security.secretsInCode ? "⚠️ Secrets may be in version control." : "No obvious secret exposure found."}`,
    how: `Priority security actions: ${[
      !ctx.security.hasAuthProvider ? "Implement an authentication provider (JWT, OAuth, session-based)" : null,
      ctx.security.secretsInCode ? "Remove all secrets from code — use environment variables exclusively" : null,
      !ctx.environment.hasDocumentation ? "Document required environment variables in .env.example" : null,
      ctx.security.dependencyCount > 100 ? "Audit production dependencies — consider removing unused packages" : null,
    ].filter(Boolean).join("; ") || "Security baseline is acceptable — continue with regular dependency audits."}`,
    tradeoffs: [
      { pro: "Authentication providers reduce custom auth risk", con: "Third-party auth introduces external dependency" },
      { pro: "Minimal dependencies reduce attack surface", con: "May require more custom code for missing functionality" },
    ],
    risks: [
      !ctx.security.hasAuthProvider ? "No authentication detected — all endpoints may be publicly accessible" : null,
      ctx.security.secretsInCode ? "Secrets in version control are permanently exposed — rotate all credentials" : null,
      ctx.security.dependencyCount > 100 ? `${ctx.security.dependencyCount} production dependencies — large attack surface` : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "JWT-based Authentication", description: "Stateless token-based auth — suitable for APIs and SPAs", tradeoffs: ["No server-side session storage needed", "Token revocation requires blocklist", "Industry standard"] },
      { title: "Session-based Authentication", description: "Server-side sessions with cookie transport", tradeoffs: ["Simpler revocation", "Requires session store (Redis, DB)", "Traditional web apps"] },
    ],
  }),

  architecture: (ctx, result) => ({
    why: `Architecture analysis matched ${result.signals.length} signals. Project is classified as ${ctx.projectType}. ${ctx.architecture.isMonorepo ? "Monorepo structure detected — multiple packages co-located." : "Single-package project."} Health score: ${ctx.health.overallScore}/100 (grade ${ctx.health.grade}).`,
    how: `Architectural improvements: ${[
      ctx.projectType === "unknown" ? "Add project metadata or a package.json name to clarify project type" : null,
      ctx.frameworks.length === 0 ? "No framework detected — consider adding a recognized framework for better tooling" : null,
      !ctx.build.buildCommand ? "Add a build script to package.json" : null,
      ctx.health.architectureScore < 70 ? "Improve file organization — group related files by feature or domain" : null,
    ].filter(Boolean).join("; ") || "Architecture is well-structured — focus on incremental improvements."}`,
    tradeoffs: [
      { pro: "Monorepo co-locates related code for easier refactoring", con: "Monorepos increase build complexity and CI time" },
      { pro: "Framework adoption provides conventions and community support", con: "Framework lock-in can impede future migrations" },
    ],
    risks: [
      ctx.health.architectureScore < 50 ? "Low architecture score suggests structural technical debt" : null,
      ctx.projectType === "unknown" ? "Unclassified project type limits automated tooling and guidance accuracy" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Feature-based File Organization", description: "Group files by feature (auth/, users/, dashboard/) rather than type (controllers/, models/)", tradeoffs: ["Easier navigation", "Clearer ownership", "Scales with team size"] },
      { title: "Domain-driven Design", description: "Organize code around business domains with bounded contexts", tradeoffs: ["Strong encapsulation", "Steeper learning curve", "Best for complex domains"] },
    ],
  }),

  database: (ctx, result) => ({
    why: `Database assessment: ${ctx.databases.length} database(s) detected. ${ctx.databases[0]?.hasORM ? `ORM in use (${ctx.databases[0].ormName ?? "unknown"}) — schema migrations are managed.` : "No ORM detected — raw queries increase migration risk."} Dependency health score: ${ctx.health.dependencyScore}/100.`,
    how: `Database recommendations: ${[
      !ctx.databases[0]?.hasORM ? "Adopt an ORM (Drizzle, Prisma, TypeORM) for type-safe queries and migrations" : null,
      !ctx.dependencies.hasLockFile ? "Add a lock file to pin database driver versions" : null,
      ctx.health.dependencyScore < 60 ? "Update outdated database drivers to reduce vulnerability exposure" : null,
    ].filter(Boolean).join("; ") || "Database setup looks solid — maintain regular backups and test restore procedures."}`,
    tradeoffs: [
      { pro: "ORMs provide type safety and migration management", con: "ORM abstraction can hide inefficient queries" },
      { pro: "Raw SQL gives maximum query control", con: "No migration tooling or type safety" },
    ],
    risks: [
      ctx.databases.length === 0 ? "No database detected — if data persistence is needed, this is a gap" : null,
      !ctx.databases[0]?.hasORM ? "Schema changes without migration tooling risk data loss" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Drizzle ORM", description: "TypeScript-native ORM with schema-as-code and push-based migrations", tradeoffs: ["Excellent type safety", "Lightweight", "SQL-close syntax"] },
      { title: "Prisma", description: "Schema-first ORM with auto-generated migrations", tradeoffs: ["Great developer experience", "Schema file as source of truth", "Larger bundle size"] },
    ],
  }),

  hosting: (ctx, result) => ({
    why: `Hosting analysis: project type is ${ctx.projectType}. ${ctx.architecture.hasDocker ? "Docker configuration enables container hosting." : "No Docker file — PaaS or serverless hosting is more suitable."} ${ctx.build.nodeVersion ? `Node.js ${ctx.build.nodeVersion} specified.` : "No Node.js version pinned — hosting platform will choose the runtime."}`,
    how: `Hosting setup steps: ${[
      !ctx.build.startCommand ? "Define a start command for server-based hosting" : null,
      !ctx.build.nodeVersion ? "Pin a Node.js version in .nvmrc or package.json engines field" : null,
      !ctx.environment.hasExampleFile ? "Document environment variables before configuring hosting" : null,
    ].filter(Boolean).join("; ") || "Project is ready for hosting — choose a platform that matches your traffic and budget requirements."}`,
    tradeoffs: [
      { pro: "Serverless eliminates infrastructure management", con: "Cold starts and execution time limits" },
      { pro: "VPS/dedicated gives full control", con: "Requires DevOps expertise and ongoing maintenance" },
    ],
    risks: [
      !ctx.build.nodeVersion ? "Unspecified Node.js version may cause runtime incompatibilities on hosting platforms" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "PaaS (Render, Railway, Fly.io)", description: "Zero-config deploys from git — best for most projects", tradeoffs: ["Minimal setup", "Auto-scaling", "Higher cost at scale"] },
      { title: "Serverless (Vercel, Netlify Functions, AWS Lambda)", description: "Function-level deployment with automatic scaling", tradeoffs: ["Zero idle cost", "Cold start latency", "Stateless only"] },
      { title: "Container Platform (Kubernetes, ECS, Cloud Run)", description: "Container orchestration for complex multi-service architectures", tradeoffs: ["Full control", "Complex setup", "Best for teams with DevOps capacity"] },
    ],
  }),

  cost: (ctx, result) => ({
    why: `Cost analysis identified ${result.signals.length} cost signals. ${ctx.services.hasAIProviders ? `AI providers in use (${ctx.services.aiProviders.join(", ")}) — token-based billing applies.` : ""} ${ctx.services.hasStorage ? `Storage services detected (${ctx.services.storage.join(", ")}) — usage-based cost.` : ""} ${ctx.databases.length > 0 ? "Database hosting adds ongoing infrastructure cost." : ""}`,
    how: `Cost optimization strategies: ${[
      ctx.services.hasAIProviders ? "Implement caching for AI provider responses to reduce token consumption" : null,
      ctx.security.dependencyCount > 80 ? "Audit and remove unused dependencies to reduce build and bundle costs" : null,
      ctx.databases.length > 0 ? "Size your database instance for actual load — start small and scale up" : null,
    ].filter(Boolean).join("; ") || "No immediate cost concerns — monitor usage as traffic grows."}`,
    tradeoffs: [
      { pro: "Managed services reduce operational cost", con: "Vendor pricing can increase unexpectedly" },
      { pro: "Self-hosted infrastructure is predictable", con: "Requires dedicated operations investment" },
    ],
    risks: [
      ctx.services.hasAIProviders ? "AI provider costs can spike without rate limiting and caching" : null,
      ctx.security.dependencyCount > 100 ? "Large bundle size increases CDN bandwidth costs" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Usage-based Pricing Platforms", description: "Match infrastructure cost to actual usage with serverless and managed services", tradeoffs: ["Low startup cost", "Unpredictable at scale", "No idle cost"] },
      { title: "Reserved Capacity", description: "Commit to reserved instances for predictable workloads at significant discount", tradeoffs: ["30-70% cost savings", "Upfront commitment", "Best for stable traffic"] },
    ],
  }),

  performance: (ctx, result) => ({
    why: `Performance analysis matched ${result.signals.length} signals. Health score: ${ctx.health.overallScore}/100. Code structure score: ${ctx.health.codeStructureScore}/100. ${ctx.projectType === "web-app" || ctx.projectType === "fullstack" ? "Frontend project — bundle size and load time are key metrics." : ""}`,
    how: `Performance improvements: ${[
      ctx.health.codeStructureScore < 70 ? "Refactor code structure — better organization reduces complexity overhead" : null,
      !ctx.dependencies.hasLockFile ? "Add a lock file for deterministic builds — prevents performance regressions from version drift" : null,
      ctx.projectType === "web-app" ? "Implement code splitting and lazy loading for frontend components" : null,
    ].filter(Boolean).join("; ") || "Performance baseline is acceptable — profile under real load to identify bottlenecks."}`,
    tradeoffs: [
      { pro: "Code splitting reduces initial bundle size", con: "Adds routing complexity and waterfall requests" },
      { pro: "Caching at multiple layers reduces latency", con: "Cache invalidation is complex and error-prone" },
    ],
    risks: [
      ctx.health.overallScore < 50 ? "Low health score suggests unresolved structural issues that may impact runtime performance" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Edge Caching (CDN)", description: "Serve static assets from geographically distributed edge nodes", tradeoffs: ["Dramatic latency reduction", "Cache invalidation complexity", "Low additional cost"] },
      { title: "Database Query Optimization", description: "Add indexes, query plans analysis, and N+1 elimination", tradeoffs: ["High impact per effort", "Requires DB expertise", "Targeted improvements"] },
    ],
  }),

  scalability: (ctx, result) => ({
    why: `Scalability assessment matched ${result.signals.length} signals. ${ctx.architecture.hasDocker ? "Docker configuration supports horizontal scaling." : "No containerization — vertical scaling only without architectural changes."} ${ctx.architecture.isMonorepo ? "Monorepo enables independent service scaling." : ""} ${ctx.databases.length > 0 ? "Database is a potential scalability bottleneck — connection pooling is important." : ""}`,
    how: `Scalability preparation: ${[
      !ctx.architecture.hasDocker ? "Add Docker configuration to enable horizontal scaling via container orchestration" : null,
      ctx.databases.length > 0 ? "Implement connection pooling (PgBouncer, built-in pool) before scaling database load" : null,
      ctx.services.hasStorage ? "Ensure storage layer is shared — local filesystem storage prevents horizontal scaling" : null,
    ].filter(Boolean).join("; ") || "Architecture supports scaling — focus on load testing to identify bottlenecks before they occur."}`,
    tradeoffs: [
      { pro: "Horizontal scaling handles traffic spikes elastically", con: "Requires stateless application design" },
      { pro: "Vertical scaling is simpler to implement", con: "Hard limits and single point of failure" },
    ],
    risks: [
      !ctx.architecture.hasDocker ? "No containerization makes horizontal scaling difficult without infrastructure changes" : null,
      ctx.databases.length > 0 && !ctx.architecture.hasDocker ? "Database connections from multiple instances require pooling strategy" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Horizontal Scaling with Load Balancer", description: "Run multiple application instances behind a load balancer", tradeoffs: ["Linear capacity scaling", "Requires stateless design", "Higher operational complexity"] },
      { title: "Serverless Auto-scaling", description: "Automatic instance management based on request volume", tradeoffs: ["Zero scaling configuration", "Cold start latency", "Function execution limits"] },
    ],
  }),

  monitoring: (ctx, result) => ({
    why: `Monitoring assessment matched ${result.signals.length} signals. ${ctx.projectType === "api" || ctx.projectType === "fullstack" ? "Server project requires request and error monitoring." : ""} ${ctx.databases.length > 0 ? "Database usage requires query performance monitoring." : ""} Current health score: ${ctx.health.overallScore}/100.`,
    how: `Monitoring implementation: ${[
      ctx.projectType === "api" || ctx.projectType === "fullstack" ? "Integrate structured logging (Pino, Winston) and an error tracker (Sentry)" : null,
      ctx.databases.length > 0 ? "Enable query logging and set up slow-query alerts" : null,
      ctx.environment.required.length > 0 ? "Add environment-specific monitoring endpoints (health check, metrics)" : null,
    ].filter(Boolean).join("; ") || "Add monitoring incrementally — start with error tracking and build toward full observability."}`,
    tradeoffs: [
      { pro: "Full observability enables rapid incident response", con: "Monitoring infrastructure adds operational overhead and cost" },
      { pro: "Structured logging is searchable and queryable", con: "Log volume can be expensive at scale" },
    ],
    risks: [
      ctx.projectType === "api" && result.signals.length < 2 ? "API project without monitoring is blind to production errors" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Application Performance Monitoring (APM)", description: "Full trace visibility from request to database query", tradeoffs: ["Detailed insight", "High cost at volume", "Vendor lock-in risk"] },
      { title: "Open-source Stack (Prometheus + Grafana)", description: "Self-hosted metrics collection and visualization", tradeoffs: ["No per-metric cost", "Setup and maintenance overhead", "Full data ownership"] },
    ],
  }),

  migration: (ctx, result) => ({
    why: `Migration assessment matched ${result.signals.length} signals. ${ctx.databases[0]?.hasORM ? `ORM (${ctx.databases[0].ormName ?? "detected"}) provides migration tooling.` : "No ORM — schema migrations are manual and high-risk."} ${ctx.dependencies.total > 50 ? `${ctx.dependencies.total} dependencies — large surface for breaking changes during upgrades.` : ""} ${ctx.architecture.isMonorepo ? "Monorepo: coordinate migrations across all packages." : ""}`,
    how: `Migration strategy: ${[
      !ctx.databases[0]?.hasORM ? "Adopt an ORM with built-in migration tooling before making schema changes" : null,
      !ctx.dependencies.hasLockFile ? "Add a lock file before upgrading any dependencies" : null,
      ctx.architecture.isMonorepo ? "Create a migration runbook that covers all workspace packages" : null,
    ].filter(Boolean).join("; ") || "Migration prerequisites are in place — use blue-green or rolling deployment strategies for zero-downtime migrations."}`,
    tradeoffs: [
      { pro: "Blue-green deployments enable zero-downtime migrations", con: "Requires double the infrastructure temporarily" },
      { pro: "Incremental migrations reduce risk", con: "Multiple deployments slow the migration timeline" },
    ],
    risks: [
      !ctx.databases[0]?.hasORM ? "Manual schema migrations without version control create data loss risk" : null,
      ctx.dependencies.total > 100 ? "High dependency count increases the blast radius of major version upgrades" : null,
    ].filter(Boolean) as string[],
    alternatives: [
      { title: "Blue-Green Deployment", description: "Maintain two production environments and switch traffic atomically", tradeoffs: ["Zero downtime", "Instant rollback capability", "Double infrastructure cost"] },
      { title: "Canary Releases", description: "Gradually shift traffic to new version while monitoring error rates", tradeoffs: ["Risk reduction via gradual rollout", "Complexity of dual-version support", "Slower migrations"] },
    ],
  }),
};

export class ExplanationEngine {
  /**
   * Generate a full explanation for a decision.
   * This MUST be called for every decision — never return a decision without explanation.
   */
  explain(ctx: AIContext, decisionType: DecisionType, ruleEngineResult: RuleEngineResult): Explanation {
    const generator = EXPLANATIONS[decisionType];
    return generator(ctx, ruleEngineResult);
  }
}

export const explanationEngine = new ExplanationEngine();
