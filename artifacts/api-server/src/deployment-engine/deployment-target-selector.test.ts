/**
 * Unit tests for DeploymentTargetSelector
 *
 * Covers common repository types and ambiguous/edge cases.
 * Uses vitest — no DB, no API calls, pure deterministic logic.
 */
import { describe, it, expect } from "vitest";
import { DeploymentTargetSelector } from "./deployment-target-selector";
import type { DeploymentPayloadInput } from "./types";

// ─── Test fixture ─────────────────────────────────────────────────────────────

function makePayload(
  overrides: Partial<{
    projectType: string;
    frontendFramework: string;
    frontendBuildCommand: string;
    frontendOutputDirectory: string;
    frontendProvider: string;
    backendRuntime: string;
    backendFramework: string;
    backendStartCommand: string;
    backendProvider: string;
    databaseProvider: string;
    databaseOrm: string;
  }> = {},
): DeploymentPayloadInput {
  return {
    status: "INCOMPLETE",
    missingRequirements: [],
    project: {
      name: "test-project",
      type: overrides.projectType ?? "unknown",
      packageManager: "npm",
    },
    frontend: {
      framework:       overrides.frontendFramework       ?? "UNKNOWN",
      provider:        overrides.frontendProvider        ?? "UNKNOWN",
      buildCommand:    overrides.frontendBuildCommand    ?? "UNKNOWN",
      outputDirectory: overrides.frontendOutputDirectory ?? "UNKNOWN",
    },
    backend: {
      runtime:      overrides.backendRuntime      ?? "UNKNOWN",
      framework:    overrides.backendFramework    ?? "UNKNOWN",
      provider:     overrides.backendProvider     ?? "UNKNOWN",
      startCommand: overrides.backendStartCommand ?? "UNKNOWN",
      port:         "UNKNOWN",
    },
    database: {
      provider:      overrides.databaseProvider ?? "UNKNOWN",
      orm:           overrides.databaseOrm      ?? "UNKNOWN",
      migrationTool: "UNKNOWN",
    },
    environment: {},
    deploymentOrder: [],
    metadata: {
      generatedAt:    new Date().toISOString(),
      payloadVersion: "1.0",
      confidence:     80,
      projectId:      "test-project-id",
    },
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

const selector = new DeploymentTargetSelector();

// ── Frontend selection ────────────────────────────────────────────────────────

describe("Frontend target selection", () => {
  it("Next.js → Vercel, high confidence, nextjs slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "Next.js", frontendBuildCommand: "npm run build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("nextjs");
  });

  it("Remix → Vercel, high confidence, remix slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "Remix", frontendBuildCommand: "npm run build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("remix");
  });

  it("Gatsby → Netlify, high confidence", () => {
    const result = selector.select(makePayload({ frontendFramework: "Gatsby", frontendBuildCommand: "gatsby build" }));
    expect(result.frontend?.provider).toBe("Netlify");
    expect(result.frontend?.confidence).toBe("high");
  });

  it("Astro → Netlify, medium confidence", () => {
    const result = selector.select(makePayload({ frontendFramework: "Astro", frontendBuildCommand: "astro build" }));
    expect(result.frontend?.provider).toBe("Netlify");
    expect(result.frontend?.confidence).toBe("medium");
    expect(result.frontend?.frameworkSlug).toBe("astro");
  });

  it("Nuxt → Vercel, high confidence, nuxtjs slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "Nuxt", frontendBuildCommand: "nuxt build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("nuxtjs");
  });

  it("React SPA → Vercel, high confidence, create-react-app slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "React", frontendBuildCommand: "npm run build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("create-react-app");
  });

  it("Vite → Vercel, high confidence, vite slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "Vite", frontendBuildCommand: "vite build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("vite");
  });

  it("Vue → Vercel, high confidence, vue slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "Vue", frontendBuildCommand: "npm run build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("vue");
  });

  it("Angular → Vercel, high confidence, angular slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "Angular", frontendBuildCommand: "ng build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("angular");
  });

  it("SvelteKit → Vercel, high confidence, sveltekit slug", () => {
    const result = selector.select(makePayload({ frontendFramework: "SvelteKit", frontendBuildCommand: "vite build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("high");
    expect(result.frontend?.frameworkSlug).toBe("sveltekit");
  });

  it("UNKNOWN framework + build command → Vercel, low confidence, no slug", () => {
    const result = selector.select(makePayload({ frontendBuildCommand: "npm run build" }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("low");
    expect(result.frontend?.frameworkSlug).toBeUndefined();
  });

  it("Pure API project (type=api) with no frontend signals → null frontend", () => {
    const result = selector.select(makePayload({
      projectType: "api",
      backendRuntime: "Node.js",
      backendStartCommand: "node src/index.js",
    }));
    expect(result.frontend).toBeNull();
  });

  it("Static output signals (outDir + buildCmd, no backend) → Vercel CDN, medium confidence", () => {
    const result = selector.select(makePayload({
      frontendBuildCommand:    "npm run build",
      frontendOutputDirectory: "dist",
      // no backend signals
    }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.frontend?.confidence).toBe("medium");
  });
});

// ── Backend selection ─────────────────────────────────────────────────────────

describe("Backend target selection", () => {
  it("Node.js runtime → Render, high confidence, web_service", () => {
    const result = selector.select(makePayload({ backendRuntime: "Node.js", backendStartCommand: "node dist/index.js" }));
    expect(result.backend?.provider).toBe("Render");
    expect(result.backend?.confidence).toBe("high");
    expect(result.backend?.serviceType).toBe("web_service");
  });

  it("Python runtime → Render, high confidence, web_service", () => {
    const result = selector.select(makePayload({ backendRuntime: "Python", backendStartCommand: "uvicorn main:app" }));
    expect(result.backend?.provider).toBe("Render");
    expect(result.backend?.confidence).toBe("high");
    expect(result.backend?.serviceType).toBe("web_service");
  });

  it("Go runtime → Railway, medium confidence", () => {
    const result = selector.select(makePayload({ backendRuntime: "Go", backendStartCommand: "./app" }));
    expect(result.backend?.provider).toBe("Railway");
    expect(result.backend?.confidence).toBe("medium");
  });

  it("Rust runtime → Railway, medium confidence", () => {
    const result = selector.select(makePayload({ backendRuntime: "Rust", backendStartCommand: "./target/release/server" }));
    expect(result.backend?.provider).toBe("Railway");
    expect(result.backend?.confidence).toBe("medium");
  });

  it("Express framework (no runtime) → Render, medium, web_service", () => {
    const result = selector.select(makePayload({ backendFramework: "Express", backendStartCommand: "node index.js" }));
    expect(result.backend?.provider).toBe("Render");
    expect(result.backend?.confidence).toBe("medium");
    expect(result.backend?.serviceType).toBe("web_service");
  });

  it("FastAPI framework → Render, medium, web_service", () => {
    const result = selector.select(makePayload({ backendFramework: "FastAPI", backendStartCommand: "uvicorn app.main:app" }));
    expect(result.backend?.provider).toBe("Render");
    expect(result.backend?.confidence).toBe("medium");
    expect(result.backend?.serviceType).toBe("web_service");
  });

  it("NestJS framework → Render, medium, web_service", () => {
    const result = selector.select(makePayload({ backendFramework: "NestJS", backendStartCommand: "node dist/main" }));
    expect(result.backend?.provider).toBe("Render");
    expect(result.backend?.confidence).toBe("medium");
  });

  it("UNKNOWN runtime + start command → Render, low confidence", () => {
    const result = selector.select(makePayload({ backendStartCommand: "node server.js" }));
    expect(result.backend?.provider).toBe("Render");
    expect(result.backend?.confidence).toBe("low");
  });

  it("Frontend-only SPA (type=web-app, no backend signals) → null backend", () => {
    const result = selector.select(makePayload({
      projectType:          "web-app",
      frontendFramework:    "React",
      frontendBuildCommand: "npm run build",
    }));
    expect(result.backend).toBeNull();
  });
});

// ── Database selection ────────────────────────────────────────────────────────

describe("Database target selection", () => {
  it("PostgreSQL → Neon, high confidence", () => {
    const result = selector.select(makePayload({ databaseProvider: "PostgreSQL" }));
    expect(result.database?.provider).toBe("Neon");
    expect(result.database?.confidence).toBe("high");
  });

  it("Neon (explicit) → Neon, high confidence", () => {
    const result = selector.select(makePayload({ databaseProvider: "Neon" }));
    expect(result.database?.provider).toBe("Neon");
    expect(result.database?.confidence).toBe("high");
  });

  it("MySQL → PlanetScale, high confidence", () => {
    const result = selector.select(makePayload({ databaseProvider: "MySQL" }));
    expect(result.database?.provider).toBe("PlanetScale");
    expect(result.database?.confidence).toBe("high");
  });

  it("MongoDB → MongoDB Atlas, high confidence", () => {
    const result = selector.select(makePayload({ databaseProvider: "MongoDB" }));
    expect(result.database?.provider).toBe("MongoDB Atlas");
    expect(result.database?.confidence).toBe("high");
  });

  it("Redis → Upstash, high confidence", () => {
    const result = selector.select(makePayload({ databaseProvider: "Redis" }));
    expect(result.database?.provider).toBe("Upstash");
    expect(result.database?.confidence).toBe("high");
  });

  it("SQLite → provider none, high confidence", () => {
    const result = selector.select(makePayload({ databaseProvider: "SQLite" }));
    expect(result.database?.provider).toBe("none");
    expect(result.database?.confidence).toBe("high");
  });

  it("Prisma ORM + UNKNOWN provider → Neon, low confidence", () => {
    const result = selector.select(makePayload({ databaseOrm: "Prisma" }));
    expect(result.database?.provider).toBe("Neon");
    expect(result.database?.confidence).toBe("low");
  });

  it("Mongoose ORM + UNKNOWN provider → MongoDB Atlas, low confidence", () => {
    const result = selector.select(makePayload({ databaseOrm: "Mongoose" }));
    expect(result.database?.provider).toBe("MongoDB Atlas");
    expect(result.database?.confidence).toBe("low");
  });

  it("No database signals → null", () => {
    const result = selector.select(makePayload({ frontendFramework: "React" }));
    expect(result.database).toBeNull();
  });
});

// ── Composite / ambiguous cases ────────────────────────────────────────────────

describe("Composite and ambiguous cases", () => {
  it("Next.js + Node.js + PostgreSQL fullstack → Vercel + Render + Neon", () => {
    const result = selector.select(makePayload({
      frontendFramework:    "Next.js",
      frontendBuildCommand: "npm run build",
      backendRuntime:       "Node.js",
      backendStartCommand:  "node dist/server.js",
      databaseProvider:     "PostgreSQL",
    }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.backend?.provider).toBe("Render");
    expect(result.database?.provider).toBe("Neon");
    expect(result.frontend?.confidence).toBe("high");
  });

  it("React SPA (pure frontend) → Vercel only, no backend, no db", () => {
    const result = selector.select(makePayload({
      projectType:          "web-app",
      frontendFramework:    "React",
      frontendBuildCommand: "npm run build",
    }));
    expect(result.frontend?.provider).toBe("Vercel");
    expect(result.backend).toBeNull();
    expect(result.database).toBeNull();
  });

  it("Express API (type=api) → no frontend, Render backend, null db", () => {
    const result = selector.select(makePayload({
      projectType:         "api",
      backendFramework:    "Express",
      backendStartCommand: "node index.js",
    }));
    expect(result.frontend).toBeNull();
    expect(result.backend?.provider).toBe("Render");
    expect(result.database).toBeNull();
  });

  it("Gatsby + Prisma (no explicit db provider) → Netlify + null backend + Neon (low)", () => {
    const result = selector.select(makePayload({
      frontendFramework: "Gatsby",
      frontendBuildCommand: "gatsby build",
      databaseOrm: "Prisma",
    }));
    expect(result.frontend?.provider).toBe("Netlify");
    expect(result.backend).toBeNull();
    expect(result.database?.provider).toBe("Neon");
    expect(result.database?.confidence).toBe("low");
  });

  it("Go + PostgreSQL API → null frontend, Railway backend, Neon db", () => {
    const result = selector.select(makePayload({
      projectType:         "api",
      backendRuntime:      "Go",
      backendStartCommand: "./bin/server",
      databaseProvider:    "PostgreSQL",
    }));
    expect(result.frontend).toBeNull();
    expect(result.backend?.provider).toBe("Railway");
    expect(result.database?.provider).toBe("Neon");
  });

  it("Python FastAPI + MongoDB → Render backend + MongoDB Atlas", () => {
    const result = selector.select(makePayload({
      projectType:         "api",
      backendRuntime:      "Python",
      backendFramework:    "FastAPI",
      backendStartCommand: "uvicorn app.main:app --host 0.0.0.0",
      databaseProvider:    "MongoDB",
    }));
    expect(result.backend?.provider).toBe("Render");
    expect(result.database?.provider).toBe("MongoDB Atlas");
    expect(result.database?.confidence).toBe("high");
  });

  it("Next.js + SQLite (ambiguous) → Vercel frontend, Neon/none for SQLite", () => {
    const result = selector.select(makePayload({
      frontendFramework: "Next.js",
      frontendBuildCommand: "next build",
      databaseProvider: "SQLite",
    }));
    expect(result.frontend?.provider).toBe("Vercel");
    // SQLite → "none" (no cloud target)
    expect(result.database?.provider).toBe("none");
  });

  it("All UNKNOWN signals → null for all layers", () => {
    const result = selector.select(makePayload());
    expect(result.frontend).toBeNull();
    expect(result.backend).toBeNull();
    expect(result.database).toBeNull();
    expect(result.selectionSummary).toBe("no targets selected");
  });

  it("selectionSummary reflects all three layers when present", () => {
    const result = selector.select(makePayload({
      frontendFramework:    "React",
      frontendBuildCommand: "npm run build",
      backendRuntime:       "Node.js",
      backendStartCommand:  "node dist/index.js",
      databaseProvider:     "PostgreSQL",
    }));
    expect(result.selectionSummary).toContain("frontend→Vercel");
    expect(result.selectionSummary).toContain("backend→Render");
    expect(result.selectionSummary).toContain("database→Neon");
  });
});

// ── getVercelFrameworkSlug ─────────────────────────────────────────────────────

describe("getVercelFrameworkSlug", () => {
  it("maps known display names to correct slugs", () => {
    expect(selector.getVercelFrameworkSlug("Next.js")).toBe("nextjs");
    expect(selector.getVercelFrameworkSlug("next")).toBe("nextjs");
    expect(selector.getVercelFrameworkSlug("Vite")).toBe("vite");
    expect(selector.getVercelFrameworkSlug("React")).toBe("create-react-app");
    expect(selector.getVercelFrameworkSlug("Vue")).toBe("vue");
    expect(selector.getVercelFrameworkSlug("Angular")).toBe("angular");
    expect(selector.getVercelFrameworkSlug("SvelteKit")).toBe("sveltekit");
    expect(selector.getVercelFrameworkSlug("Gatsby")).toBe("gatsby");
    expect(selector.getVercelFrameworkSlug("Remix")).toBe("remix");
    expect(selector.getVercelFrameworkSlug("Astro")).toBe("astro");
    expect(selector.getVercelFrameworkSlug("Nuxt")).toBe("nuxtjs");
  });

  it("returns undefined for unknown frameworks (let Vercel auto-detect)", () => {
    expect(selector.getVercelFrameworkSlug("SomeCustomFramework")).toBeUndefined();
    expect(selector.getVercelFrameworkSlug("UNKNOWN")).toBeUndefined();
    expect(selector.getVercelFrameworkSlug("")).toBeUndefined();
  });

  it("is case-insensitive", () => {
    expect(selector.getVercelFrameworkSlug("NEXT.JS")).toBe("nextjs");
    expect(selector.getVercelFrameworkSlug("react")).toBe("create-react-app");
    expect(selector.getVercelFrameworkSlug("VITE")).toBe("vite");
  });
});
