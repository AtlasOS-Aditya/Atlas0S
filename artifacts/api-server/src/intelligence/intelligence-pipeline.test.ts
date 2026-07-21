/**
 * Intelligence Pipeline — Regression Tests
 *
 * Validates the end-to-end flow:
 *   DetectionContext → generateReport → contextBuilder.build → planGenerator.generate
 *
 * These tests run on synthetic in-memory contexts — no DB, no ZIP, no network.
 * They guard against the BUGs fixed in the session (001–013) and the SSoT changes.
 */
import { describe, it, expect } from "vitest";
import { v4 as uuidv4 } from "uuid";
import { generateReport } from "./report-generator";
import { contextBuilder } from "../ai-engine/context/context-builder";
import { planGenerator } from "../deployment-planner/plan-generator";
import { smartQuestionsEngine } from "../deployment-planner/smart-questions-engine";
import { decisionEngine } from "../ai-engine/decision/decision-engine";
import { normalizeTitle } from "./utils/deduplicate-recommendations";
import type { DetectionContext, PackageJsonContent } from "./types";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makeFile(
  filePath: string,
  opts: { dir?: boolean; size?: number } = {},
) {
  const parts = filePath.split("/");
  const name = parts[parts.length - 1];
  const ext = name.includes(".") ? "." + name.split(".").pop()! : null;
  return {
    path: filePath,
    name,
    extension: opts.dir ? null : ext,
    isDirectory: opts.dir ?? false,
    sizeBytes: opts.size ?? 200,
    depth: parts.length,
  };
}

/** React 18 + Vite 5 + pnpm monorepo (apps/web) */
function makeReactViteMonorepoContext(): DetectionContext {
  const rootPkg: PackageJsonContent = {
    name: "my-monorepo",
    version: "0.0.0",
    private: true,
    workspaces: ["apps/*"],
    scripts: { dev: "pnpm -r run dev", build: "pnpm -r run build" },
    devDependencies: { typescript: "^5.0.0" },
  };

  const webPkg: PackageJsonContent = {
    name: "my-web-app",
    version: "0.0.0",
    scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
    dependencies: { react: "^18.0.0", "react-dom": "^18.0.0" },
    devDependencies: {
      vite: "^5.0.0",
      "@vitejs/plugin-react": "^4.0.0",
      typescript: "^5.0.0",
    },
  };

  const viteConfig = `import { defineConfig } from 'vite'\nimport react from '@vitejs/plugin-react'\nexport default defineConfig({ plugins: [react()] })`;
  const pnpmWorkspace = `packages:\n  - apps/*`;

  const contentMap = new Map<string, string>([
    ["package.json", JSON.stringify(rootPkg)],
    ["pnpm-workspace.yaml", pnpmWorkspace],
    ["apps/web/package.json", JSON.stringify(webPkg)],
    ["apps/web/vite.config.ts", viteConfig],
    ["vite.config.ts", viteConfig],
  ]);

  const files = [
    makeFile("package.json"),
    makeFile("pnpm-workspace.yaml"),
    makeFile("pnpm-lock.yaml", { size: 8000 }),
    makeFile("apps", { dir: true }),
    makeFile("apps/web", { dir: true }),
    makeFile("apps/web/package.json"),
    makeFile("apps/web/vite.config.ts"),
    makeFile("apps/web/src", { dir: true }),
    makeFile("apps/web/src/App.tsx", { size: 600 }),
    makeFile("apps/web/src/main.tsx", { size: 120 }),
  ];

  return {
    files,
    filePaths: new Set(files.map((f) => f.path)),
    fileNames: new Set(files.map((f) => f.name)),
    extensions: new Map([
      [".json", 2],
      [".yaml", 2],
      [".ts", 1],
      [".tsx", 2],
    ]),
    contentMap,
    packageJsons: [rootPkg, webPkg],
    rootPackageJson: rootPkg,
    allDependencyNames: new Set([
      "react",
      "react-dom",
      "vite",
      "@vitejs/plugin-react",
      "typescript",
    ]),
  };
}

/** Express API-only project with Drizzle + PostgreSQL */
function makeExpressApiContext(): DetectionContext {
  const pkg: PackageJsonContent = {
    name: "my-api",
    version: "1.0.0",
    scripts: {
      dev: "ts-node-dev src/index.ts",
      build: "tsc",
      start: "node dist/index.js",
    },
    dependencies: {
      express: "^4.18.0",
      "drizzle-orm": "^0.29.0",
      pg: "^8.11.0",
    },
    devDependencies: {
      typescript: "^5.0.0",
      "ts-node-dev": "^2.0.0",
      "drizzle-kit": "^0.20.0",
    },
  };

  const contentMap = new Map<string, string>([
    ["package.json", JSON.stringify(pkg)],
  ]);

  const files = [
    makeFile("package.json"),
    makeFile("package-lock.json", { size: 20000 }),
    makeFile("tsconfig.json"),
    makeFile("src", { dir: true }),
    makeFile("src/index.ts", { size: 800 }),
    makeFile("src/routes", { dir: true }),
    makeFile("src/routes/users.ts", { size: 400 }),
    makeFile("src/db.ts", { size: 300 }),
  ];

  return {
    files,
    filePaths: new Set(files.map((f) => f.path)),
    fileNames: new Set(files.map((f) => f.name)),
    extensions: new Map([
      [".json", 2],
      [".ts", 4],
    ]),
    contentMap,
    packageJsons: [pkg],
    rootPackageJson: pkg,
    allDependencyNames: new Set([
      "express",
      "drizzle-orm",
      "pg",
      "typescript",
      "ts-node-dev",
      "drizzle-kit",
    ]),
  };
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function buildAll(ctx: DetectionContext) {
  const report = generateReport("test-project", "Test Project", ctx, Date.now());
  const aiCtx = contextBuilder.build({
    id: uuidv4(),
    projectId: "test-project",
    version: 1,
    intelligenceId: null,
    graphId: null,
    report,
    graph: null,
  });
  const plan = planGenerator.generate("test-project", aiCtx, {}, 60, []);
  const questions = smartQuestionsEngine.derive(plan);
  return { report, aiCtx, plan, questions };
}

async function buildAllWithDecisions(ctx: DetectionContext) {
  const base = buildAll(ctx);
  const contextId = uuidv4();
  const decisionResult = await decisionEngine.analyze(base.aiCtx, contextId);
  return { ...base, decisionResult };
}

// ─── React + Vite + pnpm monorepo ─────────────────────────────────────────────

describe("React + Vite + pnpm monorepo", () => {
  const ctx = makeReactViteMonorepoContext();
  const { report, aiCtx, plan, questions } = buildAll(ctx);

  // ── Intelligence layer ──────────────────────────────────────────────────────

  it("detects React as a framework", () => {
    expect(report.stack.frameworks.map((f) => f.name)).toContain("React");
  });

  it("BUG-001: does NOT detect Vue (vite.config.ts must not trigger Vue)", () => {
    expect(report.stack.frameworks.map((f) => f.name)).not.toContain("Vue");
  });

  it("detects 'vite build' as the build command", () => {
    expect(report.build.buildCommand).toBe("vite build");
  });

  it("detects 'dist' as the output directory (Vite default)", () => {
    expect(report.build.outputDirectory).toBe("dist");
  });

  it("detects pnpm as the package manager", () => {
    expect(report.build.packageManager?.toLowerCase()).toContain("pnpm");
  });

  it("detects this project as a monorepo", () => {
    expect(report.monorepo.isMonorepo).toBe(true);
  });

  it("reports more than 0 total dependencies (BUG-010 regression)", () => {
    expect(report.dependencies.total).toBeGreaterThan(0);
  });

  it("detects a lock file", () => {
    expect(report.dependencies.hasLockFile).toBe(true);
  });

  // ── AIContext layer ─────────────────────────────────────────────────────────

  it("maps outputDirectory into AIContext", () => {
    expect(aiCtx.build.outputDirectory).toBe("dist");
  });

  it("maps monorepoTool into AIContext", () => {
    expect(aiCtx.architecture.isMonorepo).toBe(true);
    expect(aiCtx.architecture.monorepoTool).toBeTruthy();
  });

  it("maps React framework into AIContext with frontend category", () => {
    const fw = aiCtx.frameworks.find((f) => f.name === "React");
    expect(fw).toBeDefined();
    expect(fw?.category).toBe("frontend");
  });

  // ── Plan Generator layer ────────────────────────────────────────────────────

  it("plan: frontend.outputDirectory is NOT UNKNOWN", () => {
    expect(plan.frontend.outputDirectory).not.toBe("UNKNOWN");
    expect(plan.frontend.outputDirectory).toBe("dist");
  });

  it("plan: frontend.buildCommand is NOT UNKNOWN", () => {
    expect(plan.frontend.buildCommand).not.toBe("UNKNOWN");
  });

  it("plan: frontend.packageManager is NOT UNKNOWN", () => {
    expect(plan.frontend.packageManager).not.toBe("UNKNOWN");
  });

  it("plan: frontend.framework is NOT UNKNOWN", () => {
    expect(plan.frontend.framework).not.toBe("UNKNOWN");
  });

  it("plan: missingFields does not include outputDirectory when detected", () => {
    const fieldNames = plan.missingFields.map((f) => f.field);
    expect(fieldNames).not.toContain("outputDirectory");
  });

  it("plan: missingFields does not include buildCommand when detected", () => {
    const fieldNames = plan.missingFields.map((f) => f.field);
    expect(fieldNames).not.toContain("buildCommand");
  });

  it("plan: confidence > 0", () => {
    expect(plan.confidence).toBeGreaterThan(0);
  });

  // ── Smart Questions layer ───────────────────────────────────────────────────

  it("smart questions: no build_config questions when framework+build detected", () => {
    const buildQ = questions.filter((q) => q.category === "build_config");
    expect(buildQ).toHaveLength(0);
  });

  // ── Deduplication ───────────────────────────────────────────────────────────

  it("dedup: report.recommendations has no duplicate normalised titles", () => {
    const { report } = buildAll(makeReactViteMonorepoContext());
    const keys = report.recommendations.map(r => normalizeTitle(r.title));
    const unique = new Set(keys);
    expect(unique.size).toBe(keys.length);
  });

  it("dedup: no title appears in both report.recommendations and Decisions panel", async () => {
    const { report, decisionResult } = await buildAllWithDecisions(makeReactViteMonorepoContext());
    const reportKeys = new Set(report.recommendations.map(r => normalizeTitle(r.title)));
    const decisionRecs = decisionResult.decisions.flatMap(d => d.recommendations);
    const overlapping = decisionRecs.filter(r => reportKeys.has(normalizeTitle(r.title)));
    expect(overlapping).toHaveLength(0);
  });
});

// ─── Express API + Drizzle + npm ──────────────────────────────────────────────

describe("Express API + Drizzle + npm", () => {
  const ctx = makeExpressApiContext();
  const { report, aiCtx, plan } = buildAll(ctx);

  it("detects Express as a framework", () => {
    expect(report.stack.frameworks.map((f) => f.name)).toContain("Express");
  });

  it("detects 'tsc' / TypeScript build command", () => {
    expect(report.build.buildCommand).toBeTruthy();
  });

  it("detects 'node dist/index.js' start command", () => {
    expect(report.build.startCommand).toBeTruthy();
  });

  it("detects PostgreSQL as a database", () => {
    expect(report.stack.databases.map((d) => d.name)).toContain("PostgreSQL");
  });

  it("detects Drizzle ORM", () => {
    const ormNames = report.stack.orms.map((o) => o.name.toLowerCase());
    expect(ormNames.some(n => n.includes("drizzle"))).toBe(true);
  });

  it("detects an npm lock file", () => {
    expect(report.dependencies.hasLockFile).toBe(true);
  });

  it("maps startCommand into AIContext", () => {
    expect(aiCtx.build.startCommand).toBeTruthy();
  });

  it("plan: backend.startCommand is NOT UNKNOWN", () => {
    expect(plan.backend.startCommand).not.toBe("UNKNOWN");
  });

  it("plan: database.provider is NOT UNKNOWN", () => {
    expect(plan.database.provider).not.toBe("UNKNOWN");
  });

  it("plan: database.orm is NOT UNKNOWN and not None", () => {
    expect(plan.database.orm).not.toBe("UNKNOWN");
    expect(plan.database.orm).not.toBe("None");
  });

  it("plan: missingFields does not include database when detected", () => {
    const fieldNames = plan.missingFields.map((f) => f.field);
    expect(fieldNames).not.toContain("database");
  });

  // ── Deduplication ───────────────────────────────────────────────────────────

  it("dedup: report.recommendations has no duplicate normalised titles", () => {
    const { report } = buildAll(makeExpressApiContext());
    const keys = report.recommendations.map(r => normalizeTitle(r.title));
    const unique = new Set(keys);
    expect(unique.size).toBe(keys.length);
  });

  it("dedup: no title appears in both report.recommendations and Decisions panel", async () => {
    const { report, decisionResult } = await buildAllWithDecisions(makeExpressApiContext());
    const reportKeys = new Set(report.recommendations.map(r => normalizeTitle(r.title)));
    const decisionRecs = decisionResult.decisions.flatMap(d => d.recommendations);
    const overlapping = decisionRecs.filter(r => reportKeys.has(normalizeTitle(r.title)));
    expect(overlapping).toHaveLength(0);
  });
});
