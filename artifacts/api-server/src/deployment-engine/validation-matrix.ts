/**
 * Validation Matrix — LB-005
 *
 * Pure deterministic pre-deployment validator.
 * No API calls. No database access. No side effects.
 *
 * The orchestrator passes a pre-resolved ValidationContext (credentials, repo
 * presence, payload, target selection) so every check is a pure data transform.
 *
 * Severity contract:
 *   FAIL    — deployment MUST stop; the item guarantees no useful output
 *   WARNING — deployment may proceed; partial or degraded output is possible
 *   PASS    — no action required
 *
 * Currently only one condition is FAIL-grade: no deployment targets selected
 * when a payload is present (nothing would deploy — a guaranteed no-op).
 * All other negative conditions are WARNING (providers can often auto-detect
 * or partial deployments still produce value).
 */

import type { DeploymentPayloadInput, DeploymentTargetResult } from "./types";

// ─── Public types ─────────────────────────────────────────────────────────────

export type ValidationSeverity = "PASS" | "WARNING" | "FAIL";

export interface ValidationItem {
  /** Short machine-readable identifier, e.g. "REPO_DETECTED". */
  code: string;
  severity: ValidationSeverity;
  title: string;
  description: string;
  /** Empty string for PASS items — no action needed. */
  recommendation: string;
}

export interface ValidationReport {
  items: ValidationItem[];
  passed: number;
  warnings: number;
  failures: number;
  /** true when any item is FAIL — orchestrator must abort the deployment run. */
  shouldHalt: boolean;
}

/**
 * Pre-resolved deployment context supplied by the orchestrator.
 * All values that require DB or API access are lifted out so the validator
 * stays pure and fully unit-testable without mocks.
 */
export interface ValidationContext {
  /** Deployment payload from the frontend generator, or undefined when absent. */
  payload: DeploymentPayloadInput | undefined;
  /** Target-selector output, or null when no payload was provided. */
  targetResult: DeploymentTargetResult | null;
  /** Whether a Vercel credential was resolved by the orchestrator. */
  hasVercelCred: boolean;
  /** Whether a Render credential was resolved by the orchestrator. */
  hasRenderCred: boolean;
  /** Whether a Neon credential was resolved by the orchestrator. */
  hasNeonCred: boolean;
  /** Whether a repository (repoOwner + repoName) is connected to the project. */
  hasRepo: boolean;
}

// ─── Sentinel detection ───────────────────────────────────────────────────────
// Must stay consistent with deployment-target-selector.ts and the orchestrator's
// own isSentinel helper. These values represent "not yet resolved" — they are
// NOT real build/deploy values and must not be forwarded to providers.

const SENTINEL_VALUES = new Set(["", "UNKNOWN", "DETECTED", "N/A", "none"]);

/** Returns true when v is a non-sentinel, non-empty string. */
function isSet(v: string | null | undefined): boolean {
  if (!v) return false;
  return !SENTINEL_VALUES.has(v.trim());
}

// ─── Placeholder detection ────────────────────────────────────────────────────
// Recognisable placeholder patterns that are technically non-empty strings but
// clearly not real production values (e.g. "TODO", "your_api_key_here").

const PLACEHOLDER_PATTERNS = [
  "todo",
  "fixme",
  "change_me",
  "changeme",
  "change-me",
  "placeholder",
  "replace_me",
  "replaceme",
  "your_",
  "<your",
  "example.com",
  "xxxxxxxx",
];

function isPlaceholder(v: string): boolean {
  const lower = v.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((p) => lower.includes(p));
}

// ─── Database knowledge ───────────────────────────────────────────────────────

/** Providers supported for automatic provisioning in Atlas OS. */
const SUPPORTED_DB_PROVIDERS = [
  "postgresql", "postgres", "neon", "supabase",
  "sqlite", "mysql", "mongodb", "atlas",
];

/**
 * Frameworks where Vercel auto-detects outputDirectory.
 * For all other frameworks a missing outputDirectory generates a WARNING because
 * the provider may default to the project root, which is rarely correct.
 */
const AUTO_OUTPUT_FRAMEWORKS = [
  "nextjs", "next.js", "next", "remix", "gatsby", "hydrogen",
];

/**
 * ORM → compatible database provider substrings.
 * Unknown ORMs are assumed compatible (no false positives).
 */
const ORM_COMPAT: Record<string, string[]> = {
  prisma:    ["postgresql", "postgres", "mysql", "sqlite", "mongodb"],
  drizzle:   ["postgresql", "postgres", "mysql", "sqlite"],
  typeorm:   ["postgresql", "postgres", "mysql", "sqlite", "mongodb"],
  mongoose:  ["mongodb"],
  sequelize: ["postgresql", "postgres", "mysql", "sqlite"],
  knex:      ["postgresql", "postgres", "mysql", "sqlite"],
};

function isOrmCompatible(orm: string, dbProvider: string): boolean {
  const ormKey = orm.toLowerCase().trim();
  const dbKey  = dbProvider.toLowerCase().trim();
  const compat = ORM_COMPAT[ormKey];
  if (!compat) return true; // unknown ORM — no false positive
  return compat.some((p) => dbKey.includes(p) || p.includes(dbKey));
}

// ─── Item constructors ────────────────────────────────────────────────────────

function pass(code: string, title: string, description: string): ValidationItem {
  return { code, severity: "PASS", title, description, recommendation: "" };
}

function warn(code: string, title: string, description: string, recommendation: string): ValidationItem {
  return { code, severity: "WARNING", title, description, recommendation };
}

function fail(code: string, title: string, description: string, recommendation: string): ValidationItem {
  return { code, severity: "FAIL", title, description, recommendation };
}

// ─── Validator ────────────────────────────────────────────────────────────────

export class ValidationMatrix {
  /**
   * Run all applicable validation checks against the pre-resolved context.
   * Returns a ValidationReport — the orchestrator must inspect `shouldHalt`
   * and abort when it is true.
   */
  validate(ctx: ValidationContext): ValidationReport {
    const items: ValidationItem[] = [];

    this.validateRepository(ctx, items);

    if (ctx.payload) {
      this.validateFrontend(ctx, items);
      this.validateBackend(ctx, items);
      this.validateDatabase(ctx, items);
      this.validateEnvironment(ctx, items);
      this.validateDeployment(ctx, items);
    }

    this.validateCredentials(ctx, items);

    const passed   = items.filter((i) => i.severity === "PASS").length;
    const warnings = items.filter((i) => i.severity === "WARNING").length;
    const failures = items.filter((i) => i.severity === "FAIL").length;

    return { items, passed, warnings, failures, shouldHalt: failures > 0 };
  }

  // ── 1. Repository ────────────────────────────────────────────────────────────

  private validateRepository(ctx: ValidationContext, items: ValidationItem[]): void {
    if (ctx.hasRepo) {
      items.push(pass(
        "REPO_DETECTED",
        "Repository detected",
        "A repository is connected to this project.",
      ));
    } else {
      items.push(warn(
        "REPO_DETECTED",
        "No repository connected",
        "No repository is linked to this project. Providers will create a project without a linked repository, which may limit CI/CD and branch-preview options.",
        "Connect a GitHub repository via Project Settings → Repository before deploying.",
      ));
    }

    if (!ctx.payload) return;

    const projectType = ctx.payload.project.type;
    if (isSet(projectType)) {
      items.push(pass(
        "REPO_STRUCTURE",
        "Valid project structure detected",
        `Project type identified as: ${projectType}.`,
      ));
    } else {
      items.push(warn(
        "REPO_STRUCTURE",
        "Project structure not detected",
        "The repository analysis could not determine a project type. Target selection and framework detection may be less accurate.",
        "Ensure the repository contains a recognisable entry point (package.json, go.mod, requirements.txt, Cargo.toml, etc.).",
      ));
    }
  }

  // ── 2. Frontend ──────────────────────────────────────────────────────────────

  private validateFrontend(ctx: ValidationContext, items: ValidationItem[]): void {
    const { payload, targetResult } = ctx;
    if (!payload) return;

    const fw       = payload.frontend.framework;
    const buildCmd = payload.frontend.buildCommand;
    const outDir   = payload.frontend.outputDirectory;
    const hasFrontendTarget = !!targetResult?.frontend;

    // Framework
    if (isSet(fw)) {
      items.push(pass(
        "FRONTEND_FRAMEWORK",
        "Supported framework detected",
        `Frontend framework identified as: ${fw}.`,
      ));
    } else if (hasFrontendTarget) {
      items.push(warn(
        "FRONTEND_FRAMEWORK",
        "Frontend framework not identified",
        "A frontend deployment target was selected but no framework was detected. The provider will attempt auto-detection from the repository.",
        "Add a framework declaration (e.g. in package.json or vercel.json) to improve deployment accuracy.",
      ));
    } else {
      items.push(pass(
        "FRONTEND_FRAMEWORK",
        "No frontend layer",
        "No frontend framework detected — frontend deployment will be skipped.",
      ));
    }

    // Build command
    if (isSet(buildCmd)) {
      items.push(pass(
        "FRONTEND_BUILD_CMD",
        "Build command available",
        `Build command: ${buildCmd}.`,
      ));
    } else if (hasFrontendTarget) {
      items.push(warn(
        "FRONTEND_BUILD_CMD",
        "Build command not specified",
        "No build command was detected. The provider will attempt to infer one from the detected framework.",
        "Add a build script to package.json (e.g. \"build\": \"vite build\") or specify it in vercel.json.",
      ));
    } else {
      items.push(pass(
        "FRONTEND_BUILD_CMD",
        "No frontend layer",
        "Build command check skipped — no frontend target selected.",
      ));
    }

    // Output directory
    const frameworkLower  = (fw ?? "").toLowerCase();
    const isAutoOutputFw  = AUTO_OUTPUT_FRAMEWORKS.some((f) => frameworkLower.includes(f));
    const needsExplicitOut = hasFrontendTarget && !isAutoOutputFw;

    if (isSet(outDir)) {
      items.push(pass(
        "FRONTEND_OUTPUT_DIR",
        "Output directory available",
        `Output directory: ${outDir}.`,
      ));
    } else if (needsExplicitOut) {
      items.push(warn(
        "FRONTEND_OUTPUT_DIR",
        "Output directory not specified",
        "The detected framework may require an explicit output directory (e.g. 'dist' for Vite). Without it, deployment may target the project root.",
        "Set outputDirectory in vercel.json or specify it in the deployment payload.",
      ));
    } else {
      items.push(pass(
        "FRONTEND_OUTPUT_DIR",
        "Output directory optional",
        "Framework manages output directory automatically — no explicit value needed.",
      ));
    }
  }

  // ── 3. Backend ───────────────────────────────────────────────────────────────

  private validateBackend(ctx: ValidationContext, items: ValidationItem[]): void {
    const { payload, targetResult } = ctx;
    if (!payload) return;

    const runtime  = payload.backend.runtime;
    const startCmd = payload.backend.startCommand;
    const hasBackendTarget = !!targetResult?.backend;

    // Runtime
    if (isSet(runtime)) {
      items.push(pass(
        "BACKEND_RUNTIME",
        "Runtime detected",
        `Backend runtime identified as: ${runtime}.`,
      ));
    } else if (hasBackendTarget) {
      items.push(warn(
        "BACKEND_RUNTIME",
        "Backend runtime not detected",
        "A backend deployment target was selected but no runtime was identified. The provider may fail to infer the build environment.",
        "Ensure the repository contains a clear runtime indicator (package.json for Node.js, go.mod for Go, requirements.txt for Python, Cargo.toml for Rust).",
      ));
    } else {
      items.push(pass(
        "BACKEND_RUNTIME",
        "No backend layer",
        "No backend runtime detected — backend deployment will be skipped.",
      ));
    }

    // Start command
    if (isSet(startCmd)) {
      items.push(pass(
        "BACKEND_START_CMD",
        "Start command available",
        `Start command: ${startCmd}.`,
      ));
    } else if (hasBackendTarget) {
      items.push(warn(
        "BACKEND_START_CMD",
        "Start command not specified",
        "No start command was detected. Render requires an explicit start command for web services.",
        "Add a start script to package.json (e.g. \"start\": \"node dist/index.js\") or specify it in the deployment payload. Render requires an explicit start command for web services.",
      ));
    } else {
      items.push(pass(
        "BACKEND_START_CMD",
        "No backend layer",
        "Start command check skipped — no backend target selected.",
      ));
    }
  }

  // ── 4. Database ──────────────────────────────────────────────────────────────

  private validateDatabase(ctx: ValidationContext, items: ValidationItem[]): void {
    const { payload, targetResult } = ctx;
    if (!payload) return;

    const provider = payload.database.provider;
    const orm      = payload.database.orm;
    const hasDatabaseTarget = !!targetResult?.database;

    // No database layer at all
    if (!isSet(provider)) {
      items.push(pass(
        "DB_PROVIDER",
        "No database layer",
        "No database provider detected — database provisioning will be skipped.",
      ));
      items.push(pass(
        "DB_ORM_COMPAT",
        "No database layer",
        "ORM compatibility check skipped — no database detected.",
      ));
      return;
    }

    // Provider support
    const providerLower  = provider.toLowerCase();
    const isKnownProvider = SUPPORTED_DB_PROVIDERS.some(
      (p) => providerLower.includes(p) || p.includes(providerLower),
    );

    if (isKnownProvider || hasDatabaseTarget) {
      items.push(pass(
        "DB_PROVIDER",
        "Supported database provider",
        `Database provider: ${provider}.`,
      ));
    } else {
      items.push(warn(
        "DB_PROVIDER",
        "Database provider may not be automatically provisioned",
        `"${provider}" may not be supported for automatic provisioning. Only PostgreSQL (via Neon) is provisioned automatically.`,
        "Use PostgreSQL/Neon for automatic provisioning, or configure the database connection string manually.",
      ));
    }

    // ORM compatibility
    if (isSet(orm)) {
      if (isOrmCompatible(orm, provider)) {
        items.push(pass(
          "DB_ORM_COMPAT",
          "ORM compatible with database provider",
          `${orm} is compatible with ${provider}.`,
        ));
      } else {
        items.push(warn(
          "DB_ORM_COMPAT",
          "ORM may be incompatible with database provider",
          `${orm} may not support ${provider}. Verify your ORM datasource configuration before deploying.`,
          `Check the ${orm} documentation for ${provider} support and update the datasource block accordingly.`,
        ));
      }
    } else {
      items.push(pass(
        "DB_ORM_COMPAT",
        "No ORM specified",
        "ORM compatibility check skipped — no ORM detected.",
      ));
    }
  }

  // ── 5. Credentials ───────────────────────────────────────────────────────────

  private validateCredentials(ctx: ValidationContext, items: ValidationItem[]): void {
    const { payload, targetResult, hasVercelCred, hasRenderCred, hasNeonCred } = ctx;

    // When no payload/targetResult, we don't know which layers are needed —
    // treat all providers as potentially required (warn if missing).
    const noContext = !payload && !targetResult;

    // Vercel
    const needsVercel = noContext || !!targetResult?.frontend;
    if (hasVercelCred) {
      items.push(pass("CRED_VERCEL", "Vercel credential available", "Vercel API token is configured and ready."));
    } else if (needsVercel) {
      items.push(warn(
        "CRED_VERCEL",
        "Vercel credential missing",
        "No Vercel credential found. Frontend deployment will be skipped.",
        "Add a Vercel API token in Settings → Credential Vault.",
      ));
    } else {
      items.push(pass("CRED_VERCEL", "Vercel credential not required", "No frontend deployment target — Vercel credential not needed for this deployment."));
    }

    // Render
    const needsRender = noContext || !!targetResult?.backend;
    if (hasRenderCred) {
      items.push(pass("CRED_RENDER", "Render credential available", "Render API token is configured and ready."));
    } else if (needsRender) {
      items.push(warn(
        "CRED_RENDER",
        "Render credential missing",
        "No Render credential found. Backend deployment will be skipped.",
        "Add a Render API token in Settings → Credential Vault.",
      ));
    } else {
      items.push(pass("CRED_RENDER", "Render credential not required", "No backend deployment target — Render credential not needed for this deployment."));
    }

    // Neon
    const needsNeon = noContext || targetResult?.database?.provider === "Neon";
    if (hasNeonCred) {
      items.push(pass("CRED_NEON", "Neon credential available", "Neon API key is configured and ready."));
    } else if (needsNeon) {
      items.push(warn(
        "CRED_NEON",
        "Neon credential missing",
        "No Neon credential found. Database provisioning will be skipped.",
        "Add a Neon API key in Settings → Credential Vault.",
      ));
    } else {
      items.push(pass("CRED_NEON", "Neon credential not required", "No Neon database target — Neon credential not needed for this deployment."));
    }
  }

  // ── 6. Environment ───────────────────────────────────────────────────────────

  private validateEnvironment(ctx: ValidationContext, items: ValidationItem[]): void {
    const { payload } = ctx;
    if (!payload) return;

    // Missing required values (from payload generator)
    const missing = payload.missingRequirements;
    if (missing.length === 0) {
      items.push(pass(
        "ENV_MISSING_REQUIRED",
        "All required values present",
        "The deployment payload reports no missing requirements.",
      ));
    } else {
      items.push(warn(
        "ENV_MISSING_REQUIRED",
        `${missing.length} required value(s) could not be detected`,
        `The payload generator could not resolve: ${missing.join(", ")}.`,
        "Review the deployment payload and supply the missing values manually, or ensure the repository contains the expected configuration files.",
      ));
    }

    // Placeholder values in environment variables
    const envEntries   = Object.entries(payload.environment);
    const placeholders = envEntries
      .filter(([, v]) => isSet(v) && isPlaceholder(v))
      .map(([k]) => k);

    if (placeholders.length === 0) {
      items.push(pass(
        "ENV_PLACEHOLDER_VALUES",
        "No placeholder values detected",
        "All environment variable values appear to be real configuration values.",
      ));
    } else {
      items.push(warn(
        "ENV_PLACEHOLDER_VALUES",
        `${placeholders.length} environment variable(s) contain placeholder values`,
        `These variables contain obvious placeholder text: ${placeholders.join(", ")}.`,
        "Replace placeholder values with real production values before deploying to avoid broken runtime configuration.",
      ));
    }

    // Sentinel values in environment variables (UNKNOWN, DETECTED, N/A)
    // These are non-empty strings that are still unresolved — they will be
    // stripped by the orchestrator but their presence signals incomplete detection.
    const sentinelEnvVars = envEntries
      .filter(([, v]) => v !== "" && !isSet(v))
      .map(([k]) => k);

    if (sentinelEnvVars.length === 0) {
      items.push(pass(
        "ENV_INVALID_CONFIG",
        "Environment configuration is valid",
        "No sentinel or auto-detected placeholder values found in environment variables.",
      ));
    } else {
      items.push(warn(
        "ENV_INVALID_CONFIG",
        `${sentinelEnvVars.length} environment variable(s) contain unresolved values`,
        `These variables contain auto-detection sentinel values and will be excluded from deployment: ${sentinelEnvVars.join(", ")}.`,
        "Provide real values for these variables, or remove them from the deployment payload if they are not required at build time.",
      ));
    }
  }

  // ── 7. Deployment ────────────────────────────────────────────────────────────

  private validateDeployment(ctx: ValidationContext, items: ValidationItem[]): void {
    const { payload, targetResult } = ctx;
    if (!payload) return;

    // Target selection — the only FAIL-grade check.
    // If a payload was provided but zero provider targets were selected, the
    // entire deployment run is a guaranteed no-op. Block it.
    const hasAnyTarget = !!(
      targetResult?.frontend ||
      targetResult?.backend  ||
      targetResult?.database
    );

    if (hasAnyTarget) {
      items.push(pass(
        "DEPLOY_TARGET_SELECTED",
        "Deployment targets selected",
        `Target selection: ${targetResult!.selectionSummary}.`,
      ));
    } else {
      items.push(fail(
        "DEPLOY_TARGET_SELECTED",
        "No deployment targets selected",
        "The target selector could not identify any provider for this project. Nothing would be deployed.",
        "Ensure the repository contains recognisable framework, runtime, or database signals, then regenerate the deployment payload.",
      ));
    }

    // Payload completeness
    if (payload.status === "READY") {
      items.push(pass(
        "DEPLOY_PAYLOAD_CONSISTENCY",
        "Deployment payload is complete",
        "Payload status is READY — all fields were successfully resolved by the payload generator.",
      ));
    } else {
      const missing = payload.missingRequirements;
      items.push(warn(
        "DEPLOY_PAYLOAD_CONSISTENCY",
        "Deployment payload is incomplete",
        missing.length > 0
          ? `Payload status is INCOMPLETE. Unresolved fields: ${missing.join(", ")}.`
          : "Payload status is INCOMPLETE. Some fields could not be auto-detected.",
        "Regenerate the deployment payload after resolving missing requirements, or proceed and allow providers to auto-detect from the repository.",
      ));
    }
  }
}

export const validationMatrix = new ValidationMatrix();
