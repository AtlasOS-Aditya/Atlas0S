/**
 * Deployment Planner — Recommendation Engine & Env Var Analyzer
 *
 * Regression tests that guard against unconditionally-added provider
 * recommendations (storage, auth) and auto-provided env var handling.
 *
 * Bug fixed: R2 and Clerk were injected into every plan regardless of
 * whether the project actually used them, causing 9 "missing" env vars
 * for a project that only needed 1 (DATABASE_URL).
 */

import { describe, it, expect } from "vitest";
import { RecommendationEngine } from "./recommendation-engine";
import { EnvVarAnalyzer } from "./env-var-analyzer";
import type { AIContext } from "../ai-engine/types";
import type { AnswerMap } from "./types";

// ─── Minimal AIContext fixture factory ────────────────────────────────────────

function makeCtx(overrides: Partial<AIContext> = {}): AIContext {
  return {
    id: "ctx-test",
    projectId: "proj-test",
    projectName: "test-project",
    version: 1,
    builtAt: new Date().toISOString(),
    intelligenceId: null,
    graphId: null,
    projectType: "fullstack",
    languages: [{ name: "TypeScript", percentage: 100, fileCount: 10 }],
    frameworks: [],
    databases: [],
    dependencies: {
      production: [],
      development: [],
      total: 0,
      hasLockFile: true,
    },
    environment: {
      required: [],
      optional: [],
      hasDocumentation: false,
      hasExampleFile: false,
      committedSecrets: false,
    },
    build: {
      buildCommand: null,
      startCommand: null,
      devCommand: null,
      installCommand: null,
      nodeVersion: null,
      packageManager: "npm",
      outputDirectory: null,
    },
    security: {
      hasAuthProvider: false,
      authProviders: [],
      hasEnvSecrets: false,
      secretsInCode: false,
      dependencyCount: 0,
      devDependencyCount: 0,
    },
    architecture: {
      projectType: "fullstack",
      isMonorepo: false,
      monorepoTool: null,
      primaryApp: null,
      hasDocker: false,
      configFiles: [],
      buildFiles: [],
      lockFiles: [],
    },
    health: {
      overallScore: 75,
      grade: "B",
      architectureScore: 75,
      codeStructureScore: 75,
      dependencyScore: 75,
      securityScore: 75,
      deploymentReadiness: 75,
    },
    services: {
      storage: [],
      aiProviders: [],
      hasStorage: false,
      hasAIProviders: false,
    },
    nodeCount: null,
    relationshipCount: null,
    issues: [],
    existingRecommendationTitles: [],
    isValid: true,
    validationErrors: [],
    completenessScore: 80,
    ...overrides,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const engine = new RecommendationEngine();
const analyzer = new EnvVarAnalyzer();

function getProviderNames(ctx: AIContext, answers: AnswerMap = {}): string[] {
  return engine.generate(ctx, answers).map((r) => r.providerName);
}

function getRoles(ctx: AIContext, answers: AnswerMap = {}): string[] {
  return engine.generate(ctx, answers).map((r) => r.role);
}

// ─── §1  Storage guard ────────────────────────────────────────────────────────

describe("§1 Storage — no cloud storage deps → no R2 recommendation", () => {
  it("R1.1 project with only local file storage (no aws-sdk, no @cloudflare) does not get an R2 recommendation", () => {
    const ctx = makeCtx({
      dependencies: {
        production: [
          { name: "express", version: "4.18.2", type: "production" },
          { name: "multer", version: "1.4.5", type: "production" },
        ],
        development: [],
        total: 2,
        hasLockFile: true,
      },
    });

    const providerNames = getProviderNames(ctx);
    expect(providerNames).not.toContain("Cloudflare R2");
    expect(providerNames).not.toContain("AWS S3");
  });

  it("R1.2 storage role is absent entirely when no cloud storage deps are present", () => {
    const ctx = makeCtx();
    const roles = getRoles(ctx);
    expect(roles).not.toContain("storage");
  });

  it("R1.3 R2 IS recommended when @aws-sdk/client-s3 is a dependency", () => {
    const ctx = makeCtx({
      dependencies: {
        production: [{ name: "@aws-sdk/client-s3", version: "3.500.0", type: "production" }],
        development: [],
        total: 1,
        hasLockFile: true,
      },
    });

    const roles = getRoles(ctx);
    expect(roles).toContain("storage");

    const providerNames = getProviderNames(ctx);
    expect(providerNames).toContain("Cloudflare R2");
  });

  it("R1.4 explicit storage answer overrides the dep check and adds the storage role", () => {
    // No storage deps, but user explicitly chose a provider
    const ctx = makeCtx();
    const roles = getRoles(ctx, { storage: "AWS S3" });
    expect(roles).toContain("storage");
  });
});

// ─── §2  Authentication guard ─────────────────────────────────────────────────

describe("§2 Authentication — session-auth project → no Clerk recommendation", () => {
  it("R2.1 project using SESSION_SECRET (no @clerk/* deps) does not get a Clerk recommendation", () => {
    const ctx = makeCtx({
      environment: {
        required: ["SESSION_SECRET", "DATABASE_URL"],
        optional: [],
        hasDocumentation: true,
        hasExampleFile: true,
        committedSecrets: false,
      },
      security: {
        hasAuthProvider: true,
        authProviders: ["session"],
        hasEnvSecrets: true,
        secretsInCode: false,
        dependencyCount: 3,
        devDependencyCount: 0,
      },
    });

    const providerNames = getProviderNames(ctx);
    expect(providerNames).not.toContain("Clerk");
  });

  it("R2.2 authentication role is absent for a session-auth project with no Clerk deps", () => {
    const ctx = makeCtx({
      environment: {
        required: ["SESSION_SECRET"],
        optional: [],
        hasDocumentation: false,
        hasExampleFile: false,
        committedSecrets: false,
      },
    });

    const roles = getRoles(ctx);
    expect(roles).not.toContain("authentication");
  });

  it("R2.3 Clerk IS recommended when @clerk/nextjs is a dependency", () => {
    const ctx = makeCtx({
      dependencies: {
        production: [{ name: "@clerk/nextjs", version: "4.29.0", type: "production" }],
        development: [],
        total: 1,
        hasLockFile: true,
      },
    });

    const roles = getRoles(ctx);
    expect(roles).toContain("authentication");

    const providerNames = getProviderNames(ctx);
    expect(providerNames).toContain("Clerk");
  });

  it("R2.4 project with no auth signals at all does not get an authentication recommendation", () => {
    const ctx = makeCtx({
      security: {
        hasAuthProvider: false,
        authProviders: [],
        hasEnvSecrets: false,
        secretsInCode: false,
        dependencyCount: 2,
        devDependencyCount: 1,
      },
    });

    const roles = getRoles(ctx);
    expect(roles).not.toContain("authentication");
  });
});

// ─── §3  Auto-provided env vars ───────────────────────────────────────────────

describe("§3 Auto-provided env vars — RENDER_EXTERNAL_URL is not flagged missing", () => {
  it("R3.1 RENDER_EXTERNAL_URL has autoProvided:true when Render is the hosting provider", () => {
    const ctx = makeCtx();

    const renderRecommendations = engine.generate(ctx, { hosting: "Render" });
    const envVars = analyzer.analyze(ctx, renderRecommendations);
    const renderUrlVar = envVars.find((v) => v.name === "RENDER_EXTERNAL_URL");

    expect(renderUrlVar).toBeDefined();
    expect(renderUrlVar?.autoProvided).toBe(true);
    expect(renderUrlVar?.missing).toBe(false);
  });

  it("R3.2 RENDER_EXTERNAL_URL is not counted as missing even when not in project env vars", () => {
    const ctx = makeCtx({
      environment: {
        required: ["DATABASE_URL"],
        optional: [],
        hasDocumentation: true,
        hasExampleFile: true,
        committedSecrets: false,
      },
    });

    const recommendations = engine.generate(ctx, { hosting: "Render" });
    const envVars = analyzer.analyze(ctx, recommendations);

    const missingNames = envVars.filter((v) => v.missing).map((v) => v.name);
    expect(missingNames).not.toContain("RENDER_EXTERNAL_URL");
  });

  it("R3.3 VERCEL_URL and RAILWAY_PUBLIC_DOMAIN also have autoProvided:true and are not missing", () => {
    const ctx = makeCtx();

    const vercelRecs = engine.generate(ctx, { hosting: "Vercel" });
    const vercelEnv = analyzer.analyze(ctx, vercelRecs);
    const vercelUrl = vercelEnv.find((v) => v.name === "VERCEL_URL");
    expect(vercelUrl?.autoProvided).toBe(true);
    expect(vercelUrl?.missing).toBe(false);

    const railwayRecs = engine.generate(ctx, { hosting: "Railway" });
    const railwayEnv = analyzer.analyze(ctx, railwayRecs);
    const railwayDomain = railwayEnv.find((v) => v.name === "RAILWAY_PUBLIC_DOMAIN");
    expect(railwayDomain?.autoProvided).toBe(true);
    expect(railwayDomain?.missing).toBe(false);
  });
});

// ─── §4  End-to-end: session-auth + local storage project ─────────────────────

describe("§4 Combined regression — session-auth + local storage project", () => {
  it("R4.1 a project with SESSION_SECRET and no cloud storage deps produces no Clerk or R2 env var entries", () => {
    const ctx = makeCtx({
      languages: [{ name: "TypeScript", percentage: 100, fileCount: 20 }],
      frameworks: [
        { name: "Express", confidence: "high", category: "backend", evidence: "package.json dep" },
      ],
      databases: [
        { name: "PostgreSQL", confidence: "high", hasORM: false },
      ],
      dependencies: {
        production: [
          { name: "express", version: "4.18.2", type: "production" },
          { name: "pg", version: "8.11.0", type: "production" },
          { name: "express-session", version: "1.17.3", type: "production" },
        ],
        development: [],
        total: 3,
        hasLockFile: true,
      },
      environment: {
        required: ["SESSION_SECRET", "DATABASE_URL"],
        optional: [],
        hasDocumentation: true,
        hasExampleFile: true,
        committedSecrets: false,
      },
      security: {
        hasAuthProvider: true,
        authProviders: ["session"],
        hasEnvSecrets: true,
        secretsInCode: false,
        dependencyCount: 3,
        devDependencyCount: 0,
      },
    });

    const recommendations = engine.generate(ctx, {});
    const providerNames = recommendations.map((r) => r.providerName);

    // No Clerk or R2 injected
    expect(providerNames).not.toContain("Clerk");
    expect(providerNames).not.toContain("Cloudflare R2");

    // Env var analysis: no Clerk or R2 vars should appear at all
    const envVars = analyzer.analyze(ctx, recommendations);
    const allVarNames = envVars.map((v) => v.name);
    const missingVarNames = envVars.filter((v) => v.missing).map((v) => v.name);

    // Clerk vars must not appear
    expect(allVarNames).not.toContain("CLERK_PUBLISHABLE_KEY");
    expect(allVarNames).not.toContain("CLERK_SECRET_KEY");
    expect(allVarNames).not.toContain("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");

    // R2 vars must not appear
    expect(allVarNames).not.toContain("R2_ACCOUNT_ID");
    expect(allVarNames).not.toContain("R2_ACCESS_KEY_ID");
    expect(allVarNames).not.toContain("R2_SECRET_ACCESS_KEY");
    expect(allVarNames).not.toContain("R2_BUCKET_NAME");

    // Auto-provided platform vars must not be flagged missing
    expect(missingVarNames).not.toContain("RENDER_EXTERNAL_URL");
    expect(missingVarNames).not.toContain("VERCEL_URL");
    expect(missingVarNames).not.toContain("RAILWAY_PUBLIC_DOMAIN");
  });
});
