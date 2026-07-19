/**
 * M-012A.3 — Smart Questions Engine
 *
 * Derives SmartQuestion[] from an existing StructuredDeploymentPlan.
 * Pure computation — no repository re-analysis, no DB reads or writes.
 *
 * Rules:
 *  - Never ask for a value Atlas already detected (non-UNKNOWN field)
 *  - Never ask for a provider that is already confidently recommended
 *  - Ask only for UNKNOWN fields that are actually required for deployment
 */
import { randomUUID } from "crypto";
import { StructuredDeploymentPlan } from "./types";

// ─── Types ────────────────────────────────────────────────────────────────────

export type SmartQuestionCategory =
  | "env_vars"
  | "build_config"
  | "database"
  | "provider_selection";

export type SmartQuestionValidationType = "text" | "password" | "number" | "select";

export interface SmartQuestion {
  id: string;
  category: SmartQuestionCategory;
  title: string;
  description: string;
  required: boolean;
  suggestedValue: string | null;
  validationType: SmartQuestionValidationType;
  selectOptions?: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const UNKNOWN = "UNKNOWN";

function isSensitiveEnvVar(name: string): boolean {
  return /SECRET|KEY|TOKEN|PASS|PWD|AUTH|PRIVATE|CERT|CREDENTIAL/i.test(name);
}

function dedup(options: (string | undefined | null)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const o of options) {
    if (o && !seen.has(o)) { seen.add(o); out.push(o); }
  }
  return out;
}

// ─── Engine ───────────────────────────────────────────────────────────────────

export class SmartQuestionsEngine {
  /**
   * Inspect the structured plan and produce exactly the questions needed
   * to fill in every deployment gap. Returns an empty array if the plan
   * already has all required information.
   */
  derive(plan: StructuredDeploymentPlan): SmartQuestion[] {
    const questions: SmartQuestion[] = [];

    // ── 1. Missing environment variables ──────────────────────────────────────
    for (const varName of plan.environment.missing) {
      questions.push({
        id: randomUUID(),
        category: "env_vars",
        title: varName,
        description: `This environment variable is required but has not been provided. Set it before deploying to avoid runtime failures.`,
        required: true,
        suggestedValue: null,
        validationType: isSensitiveEnvVar(varName) ? "password" : "text",
      });
    }

    // ── 2. Build configuration ────────────────────────────────────────────────
    const hasFrontend =
      plan.frontend.framework !== UNKNOWN ||
      plan.frontend.packageManager !== UNKNOWN;

    // A backend "exists" when we have a named framework OR both a runtime and a start command.
    // Runtime alone (e.g. Node.js inferred from TypeScript) is not enough — pure frontend
    // projects would match and receive spurious backend questions.
    const hasBackend =
      plan.backend.framework !== UNKNOWN ||
      (plan.backend.runtime !== UNKNOWN && plan.backend.startCommand !== UNKNOWN);

    if (hasFrontend && plan.frontend.buildCommand === UNKNOWN) {
      questions.push({
        id: randomUUID(),
        category: "build_config",
        title: "Frontend Build Command",
        description: `Atlas could not detect the command used to compile your frontend assets${plan.frontend.framework !== UNKNOWN ? ` (${plan.frontend.framework})` : ""}. This is required by your deployment provider.`,
        required: true,
        suggestedValue: "npm run build",
        validationType: "text",
      });
    }

    if (hasFrontend && plan.frontend.outputDirectory === UNKNOWN) {
      questions.push({
        id: randomUUID(),
        category: "build_config",
        title: "Frontend Output Directory",
        description: `Atlas could not determine where ${plan.frontend.framework !== UNKNOWN ? plan.frontend.framework : "your build tool"} writes compiled assets. Common values are dist or build.`,
        required: true,
        suggestedValue: "dist",
        validationType: "text",
      });
    }

    if (hasBackend && plan.backend.startCommand === UNKNOWN) {
      questions.push({
        id: randomUUID(),
        category: "build_config",
        title: "Backend Start Command",
        description: "Atlas could not detect the command used to start your backend server in production. Required for the deployment provider to launch your app.",
        required: true,
        suggestedValue: "node dist/index.js",
        validationType: "text",
      });
    }

    if (hasBackend && plan.backend.port === UNKNOWN) {
      questions.push({
        id: randomUUID(),
        category: "build_config",
        title: "Backend Port",
        description: "Atlas could not detect which port your backend listens on. Most deployment providers inject PORT as an environment variable — confirm your app reads it.",
        required: false,
        suggestedValue: "3000",
        validationType: "number",
      });
    }

    // ── 3. Database ───────────────────────────────────────────────────────────
    // Only ask if: (a) a database provider was expected (recommendation exists)
    //              AND (b) Atlas could not identify the actual provider
    if (
      plan.database.provider === UNKNOWN &&
      plan.providerRecommendations.database !== null
    ) {
      const rec = plan.providerRecommendations.database!;
      questions.push({
        id: randomUUID(),
        category: "database",
        title: "Database Provider",
        description: "Atlas detected that your project uses a database but could not identify the specific provider. This determines the connection string format and migration tooling.",
        required: true,
        suggestedValue: rec.recommended,
        validationType: "select",
        selectOptions: dedup([
          rec.recommended,
          ...rec.alternatives,
          "PostgreSQL",
          "MySQL",
          "MongoDB",
          "SQLite",
          "Redis",
        ]).slice(0, 6),
      });
    }

    return questions;
  }
}

export const smartQuestionsEngine = new SmartQuestionsEngine();
