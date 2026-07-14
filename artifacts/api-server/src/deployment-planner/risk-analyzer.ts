import { AIContext } from "../ai-engine/types";
import { RiskItem, AnswerMap } from "./types";

// ─── Risk Analyzer ────────────────────────────────────────────────────────────

export class RiskAnalyzer {
  analyze(ctx: AIContext, answers: AnswerMap, readinessScore: number): RiskItem[] {
    const risks: RiskItem[] = [];

    risks.push(...this.deploymentRisks(ctx, answers, readinessScore));
    risks.push(...this.configurationRisks(ctx, answers));
    risks.push(...this.securityRisks(ctx));
    risks.push(...this.dependencyRisks(ctx));
    risks.push(...this.serviceRisks(ctx, answers));

    // Sort: critical → high → medium → low
    const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    return risks.sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));
  }

  // ─── Deployment Risks ────────────────────────────────────────────────────────

  private deploymentRisks(ctx: AIContext, answers: AnswerMap, readinessScore: number): RiskItem[] {
    const risks: RiskItem[] = [];

    if (readinessScore < 50) {
      risks.push({
        category: "deployment",
        severity: "critical",
        title: "Low Deployment Readiness Score",
        description: `Your project readiness score is ${readinessScore}%. Critical gaps must be resolved before deploying.`,
        mitigation: "Complete all readiness checks in the Deployment Readiness section before proceeding.",
      });
    } else if (readinessScore < 80) {
      risks.push({
        category: "deployment",
        severity: "high",
        title: "Incomplete Deployment Readiness",
        description: `Your project readiness score is ${readinessScore}%. Several items require attention.`,
        mitigation: "Review and resolve all warnings in the Deployment Readiness checklist.",
      });
    }

    if (!ctx.build?.buildCommand) {
      risks.push({
        category: "deployment",
        severity: "high",
        title: "No Build Command Detected",
        description: "No build command was found in your project configuration.",
        mitigation: "Add a `build` script to your package.json (e.g. `npm run build`) and verify it completes without errors.",
      });
    }

    if (!ctx.build?.startCommand) {
      risks.push({
        category: "deployment",
        severity: "high",
        title: "No Start Command Detected",
        description: "No start command was found. Your hosting provider needs this to run your application.",
        mitigation: "Add a `start` script to your package.json (e.g. `node dist/index.js` or `npm start`).",
      });
    }

    if (!answers["repository"]) {
      risks.push({
        category: "deployment",
        severity: "medium",
        title: "No Git Repository Configured",
        description: "No Git repository URL was provided. Most hosting platforms require a Git connection.",
        mitigation: "Push your code to GitHub, GitLab, or Bitbucket and connect the repository to your hosting provider.",
      });
    }

    return risks;
  }

  // ─── Configuration Risks ─────────────────────────────────────────────────────

  private configurationRisks(ctx: AIContext, answers: AnswerMap): RiskItem[] {
    const risks: RiskItem[] = [];

    const requiredEnv = ctx.environment?.required ?? [];
    const hasExampleFile = ctx.environment?.hasExampleFile ?? false;
    const hasDoc = ctx.environment?.hasDocumentation ?? false;

    if (requiredEnv.length > 0 && !hasExampleFile && !hasDoc) {
      risks.push({
        category: "configuration",
        severity: "high",
        title: "Environment Variables Not Documented",
        description: `${requiredEnv.length} required environment variable(s) detected but no .env.example or documentation found.`,
        mitigation: "Create a .env.example file listing all required environment variables with placeholder values.",
      });
    }

    if (!answers["hosting"]) {
      risks.push({
        category: "configuration",
        severity: "medium",
        title: "Hosting Provider Not Selected",
        description: "No hosting provider has been selected for this deployment.",
        mitigation: "Answer the hosting smart question in the Deployment Readiness section to select a provider.",
      });
    }

    if (!answers["domain"]) {
      risks.push({
        category: "configuration",
        severity: "low",
        title: "No Custom Domain Configured",
        description: "Your app will deploy to a provider subdomain (e.g. myapp.vercel.app). A custom domain improves credibility.",
        mitigation: "Purchase a domain and configure DNS after your initial deployment succeeds.",
      });
    }

    return risks;
  }

  // ─── Security Risks ──────────────────────────────────────────────────────────

  private securityRisks(ctx: AIContext): RiskItem[] {
    const risks: RiskItem[] = [];
    const security = ctx.security;
    const environment = ctx.environment;

    if (environment?.committedSecrets) {
      risks.push({
        category: "security",
        severity: "critical",
        title: "Secrets Committed to Repository",
        description: "Environment secrets or API keys may be committed to your repository, exposing them publicly.",
        mitigation:
          "Remove all secrets from version control immediately. Use `git filter-branch` or BFG Repo-Cleaner to purge history. Rotate all exposed credentials.",
      });
    }

    if (security?.secretsInCode) {
      risks.push({
        category: "security",
        severity: "critical",
        title: "Hardcoded Secrets in Source Code",
        description: "API keys or secrets appear to be hardcoded in your source files.",
        mitigation:
          "Move all secrets to environment variables. Use a secrets manager (Doppler, AWS Secrets Manager) for production.",
      });
    }

    if (!security?.hasAuthProvider) {
      risks.push({
        category: "security",
        severity: "medium",
        title: "No Authentication Provider Detected",
        description: "Your application may not have authentication configured. Public endpoints without auth are a risk.",
        mitigation:
          "Add authentication using Clerk, Auth0, or a similar provider. Protect all sensitive API routes with auth middleware.",
      });
    }

    if (!security?.hasEnvSecrets) {
      risks.push({
        category: "security",
        severity: "medium",
        title: "No Environment Secrets Detected",
        description: "No environment-based secrets were detected. Verify that all sensitive values are stored as environment variables.",
        mitigation: "Audit your codebase for hardcoded credentials and move them to your hosting provider's environment variable configuration.",
      });
    }

    return risks;
  }

  // ─── Dependency Risks ────────────────────────────────────────────────────────

  private dependencyRisks(ctx: AIContext): RiskItem[] {
    const risks: RiskItem[] = [];
    const depCount = ctx.security?.dependencyCount ?? 0;

    if (depCount > 200) {
      risks.push({
        category: "dependency",
        severity: "medium",
        title: "Large Dependency Tree",
        description: `Your project has ${depCount} dependencies. Large dependency trees increase build times, attack surface, and bundle size.`,
        mitigation:
          "Run `npm audit` to check for vulnerabilities. Consider tree-shaking and removing unused packages. Use `bundlephobia.com` to audit bundle sizes.",
      });
    } else if (depCount > 100) {
      risks.push({
        category: "dependency",
        severity: "low",
        title: "Moderate Dependency Count",
        description: `Your project has ${depCount} dependencies. Monitor for security vulnerabilities.`,
        mitigation: "Run `npm audit` periodically and set up Dependabot or Renovate for automatic security updates.",
      });
    }

    const deps = [...ctx.dependencies.production, ...ctx.dependencies.development];
    const outdatedPatterns = deps.filter((d) => {
      const version = d.version ?? "";
      return version.startsWith("0.") || version === "*" || version === "latest";
    });

    if (outdatedPatterns.length > 0) {
      risks.push({
        category: "dependency",
        severity: "low",
        title: "Unstable Dependency Versions",
        description: `${outdatedPatterns.length} dependency/dependencies use wildcard or pre-release versions (0.x, *, latest).`,
        mitigation: "Pin all dependency versions in package.json to prevent unexpected breaking changes in production.",
      });
    }

    return risks;
  }

  // ─── Service Risks ───────────────────────────────────────────────────────────

  private serviceRisks(ctx: AIContext, answers: AnswerMap): RiskItem[] {
    const risks: RiskItem[] = [];
    const dbs = ctx.databases ?? [];
    const hasDatabase = dbs.length > 0 || !!answers["database"];

    if (hasDatabase && !answers["database"]) {
      risks.push({
        category: "service",
        severity: "medium",
        title: "Database Provider Not Selected",
        description: "A database was detected but no managed database provider has been selected.",
        mitigation: "Answer the database smart question to select a provider and obtain a connection string.",
      });
    }

    if (hasDatabase) {
      risks.push({
        category: "service",
        severity: "low",
        title: "No Database Backup Strategy",
        description: "No automated database backup configuration was detected.",
        mitigation:
          "Enable automated backups on your database provider. Most managed providers (Neon, Supabase, PlanetScale) include point-in-time recovery.",
      });
    }

    risks.push({
      category: "service",
      severity: "low",
      title: "No Health Check Endpoint Detected",
      description: "A `/health` or `/healthz` endpoint helps hosting providers and load balancers detect failures.",
      mitigation:
        "Add a simple health check endpoint that returns `{ status: 'ok' }` and configure your hosting provider to poll it.",
    });

    return risks;
  }
}

export const riskAnalyzer = new RiskAnalyzer();
