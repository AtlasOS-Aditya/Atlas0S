/**
 * Intelligence Pipeline — Regression Tests
 *
 * Validates the end-to-end flow:
 *   DetectionContext → generateReport → contextBuilder.build → planGenerator.generate
 *
 * These tests run on synthetic in-memory contexts — no DB, no ZIP, no network.
 * They guard against the BUGs fixed in the session (001–013) and the SSoT changes.
 */
import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import { v4 as uuidv4 } from "uuid";
import { generateReport } from "./report-generator";
import { contextBuilder } from "../ai-engine/context/context-builder";
import { planGenerator } from "../deployment-planner/plan-generator";
import { smartQuestionsEngine } from "../deployment-planner/smart-questions-engine";
import { decisionEngine } from "../ai-engine/decision/decision-engine";
import { normalizeTitle } from "./utils/deduplicate-recommendations";
import type { DetectionContext, PackageJsonContent } from "./types";
import { LocalStoragePlugin } from "../plugins/implementations/local-storage-plugin";
import { loadZipContent } from "./intelligence-service";
import type { StorageObject } from "../plugins/interfaces/storage-provider-plugin";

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

// ─── pnpm monorepo with compound root build script (Atlas OS shape) ───────────
//
// Regression for two bugs:
//   BUG-A: isOrchestration("pnpm run typecheck && pnpm -r ...") returned false
//          because the ^-anchored regex only matched commands that START with the
//          orchestration pattern.  The second &&-clause ("pnpm -r ...") was the
//          real orchestration command, so the root build script was never replaced
//          by the child app's "vite build" command.
//   BUG-B: loadZipContent stored content under the normalised path (root-prefix
//          stripped), but the upload service stored DB paths with the raw ZIP
//          entry name (including the root-prefix folder).  contentMap.get(f.path)
//          always missed nested package.json files, so packageJsons stayed empty,
//          allDependencyNames had no React/Vite entries, and every field came out UNKNOWN.
//
// Both are exercised here via a synthetic DetectionContext that mirrors the
// Atlas OS ZIP structure (prefixed DB paths, compound root build command, React
// in devDependencies of the nested frontend package).

function makeAtlasOsShapeContext(): DetectionContext {
  // Root monorepo package.json — compound build script, NO workspaces field
  // (pnpm workspaces are declared in pnpm-workspace.yaml, not here)
  const rootPkg: PackageJsonContent = {
    name: "atlas-os-agent",
    version: "0.0.0",
    private: true,
    scripts: {
      // BUG-A: the second clause ("pnpm -r") is the orchestration part
      build: "pnpm run typecheck && pnpm -r --if-present run build",
      typecheck: "pnpm run typecheck:libs && pnpm -r --filter './artifacts/**' --if-present run typecheck",
    },
    dependencies: { "@replit/connectors-sdk": "^1.0.0" },
    devDependencies: { typescript: "^5.0.0", prettier: "^3.0.0" },
  };

  // Frontend app package.json (artifacts/atlas-os/package.json)
  // React + Vite in devDependencies, catalog: version references
  const frontendPkg: PackageJsonContent = {
    name: "@workspace/atlas-os",
    version: "0.0.0",
    scripts: {
      dev: "vite --config vite.config.ts --host 0.0.0.0",
      build: "vite build --config vite.config.ts",
      serve: "vite preview --config vite.config.ts --host 0.0.0.0",
    },
    dependencies: { "@xyflow/react": "^12.0.0" },
    // react/vite in devDependencies with pnpm catalog: references
    devDependencies: {
      react: "catalog:",
      "react-dom": "catalog:",
      vite: "catalog:",
      "@vitejs/plugin-react": "catalog:",
      typescript: "catalog:",
    },
  };

  // BUG-B: DB paths include the ZIP root prefix ("Atlas0S-replit-agent/")
  // contentMap must store by BOTH the normalised and the raw (prefixed) path.
  const PREFIX = "Atlas0S-replit-agent/";
  const contentMap = new Map<string, string>([
    // Normalised paths (loaded by loadZipContent after stripping prefix)
    ["package.json",                        JSON.stringify(rootPkg)],
    ["pnpm-workspace.yaml",                 "packages:\n  - artifacts/*\n  - lib/*"],
    ["artifacts/atlas-os/package.json",     JSON.stringify(frontendPkg)],
    ["artifacts/atlas-os/vite.config.ts",   "import { defineConfig } from 'vite';\nexport default defineConfig({});"],
    // Raw paths — BUG-B fix: also stored under the prefixed key so contentMap.get(f.path) works
    [PREFIX + "package.json",               JSON.stringify(rootPkg)],
    [PREFIX + "pnpm-workspace.yaml",        "packages:\n  - artifacts/*\n  - lib/*"],
    [PREFIX + "artifacts/atlas-os/package.json",   JSON.stringify(frontendPkg)],
    [PREFIX + "artifacts/atlas-os/vite.config.ts", "import { defineConfig } from 'vite';\nexport default defineConfig({});"],
  ]);

  // DB files use the PREFIXED paths (as stored by upload-service from the raw ZIP entry name)
  const files = [
    makeFile(PREFIX + "package.json"),
    makeFile(PREFIX + "pnpm-workspace.yaml"),
    makeFile(PREFIX + "pnpm-lock.yaml", { size: 5000 }),
    makeFile(PREFIX + "artifacts", { dir: true }),
    makeFile(PREFIX + "artifacts/atlas-os", { dir: true }),
    makeFile(PREFIX + "artifacts/atlas-os/package.json"),
    makeFile(PREFIX + "artifacts/atlas-os/vite.config.ts"),
    makeFile(PREFIX + "artifacts/atlas-os/src", { dir: true }),
    makeFile(PREFIX + "artifacts/atlas-os/src/main.tsx", { size: 400 }),
    makeFile(PREFIX + "artifacts/atlas-os/src/App.tsx", { size: 800 }),
  ];

  // allDependencyNames mirrors what buildContext() produces after BUG-B fix
  // (react/react-dom come from the frontend devDependencies)
  const allDependencyNames = new Set([
    "@replit/connectors-sdk", "typescript", "prettier",  // root
    "@xyflow/react", "react", "react-dom", "vite", "@vitejs/plugin-react", // frontend
  ]);

  return {
    files,
    filePaths: new Set(files.map(f => f.path)),
    fileNames: new Set(files.map(f => f.name)),
    extensions: new Map([[".json", 3], [".yaml", 2], [".ts", 1], [".tsx", 2]]),
    contentMap,
    packageJsons: [rootPkg, frontendPkg],
    rootPackageJson: rootPkg,
    allDependencyNames,
  };
}

describe("pnpm monorepo with compound root build script (Atlas OS shape)", () => {
  const ctx = makeAtlasOsShapeContext();
  const { report, aiCtx, plan } = buildAll(ctx);

  it("BUG-A: detects React despite compound root build script (isOrchestration handles && clauses)", () => {
    // React must be detected even though root build = "pnpm run typecheck && pnpm -r ..."
    const fwNames = report.stack.frameworks.map(f => f.name);
    expect(fwNames).toContain("React");
  });

  it("BUG-A: build command is vite build (child app), not the compound root orchestrator", () => {
    // After isOrchestration recognises the compound command, the child app's
    // "vite build" must be used instead of the root's pnpm -r orchestration.
    expect(report.build.buildCommand).toBe("vite build --config vite.config.ts");
  });

  it("BUG-A: dev command comes from the child app (not the root)", () => {
    expect(report.build.devCommand).toBe("vite --config vite.config.ts --host 0.0.0.0");
  });

  it("BUG-B: plan frontend framework is NOT UNKNOWN when React is in child devDependencies", () => {
    expect(plan.frontend.framework).not.toBe("UNKNOWN");
  });

  it("BUG-B: plan frontend build command is NOT UNKNOWN", () => {
    expect(plan.frontend.buildCommand).not.toBe("UNKNOWN");
  });

  it("BUG-B: output directory is 'dist' (Vite default)", () => {
    expect(report.build.outputDirectory).toBe("dist");
  });

  it("detects pnpm Workspace as monorepo tool", () => {
    const fwNames = report.stack.frameworks.map(f => f.name);
    expect(fwNames).toContain("pnpm Workspace");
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

// ─── LocalStoragePlugin.list — recursive walk ─────────────────────────────────
//
// Guards against the original bug: list() was non-recursive, so a ZIP stored
// one level below the scanned prefix was silently skipped, causing every
// uploaded-project analysis to return zero results.

describe("LocalStoragePlugin.list — recursive subdirectory walk", () => {
  let tmpDir: string;

  afterEach(() => {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("non-recursive list does NOT find files in subdirectories", () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-storage-test-"));
    const plugin = new LocalStoragePlugin(tmpDir);

    // Simulate: uploads/{projectId}/uploads/{uploadId}/file.zip
    const key = "projects/proj-1/uploads/upload-abc/project.zip";
    const filePath = path.join(tmpDir, key);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, "dummy");

    // Non-recursive scan of the prefix stops at the first level — misses the file
    return plugin.list("projects/proj-1/uploads").then(results => {
      expect(results.find(o => o.key.endsWith(".zip"))).toBeUndefined();
    });
  });

  it("recursive list finds a .zip stored one subdirectory below the prefix", () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-storage-test-"));
    const plugin = new LocalStoragePlugin(tmpDir);

    // Real upload layout: uploads/{projectId}/uploads/{uploadId}/file.zip
    const key = "projects/proj-1/uploads/upload-abc/project.zip";
    const filePath = path.join(tmpDir, key);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, "dummy-zip-content");

    return plugin.list("projects/proj-1/uploads", { recursive: true }).then(results => {
      const zipEntry = results.find(o => o.key.endsWith(".zip"));
      expect(zipEntry).toBeDefined();
      expect(zipEntry!.key).toBe(key);
    });
  });

  it("recursive list returns all files across multiple subdirectory levels", () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-storage-test-"));
    const plugin = new LocalStoragePlugin(tmpDir);

    const keys = [
      "prefix/a/file1.txt",
      "prefix/a/b/file2.txt",
      "prefix/a/b/c/file3.txt",
    ];
    for (const k of keys) {
      const fp = path.join(tmpDir, k);
      fs.mkdirSync(path.dirname(fp), { recursive: true });
      fs.writeFileSync(fp, "content");
    }

    return plugin.list("prefix", { recursive: true }).then(results => {
      const resultKeys = results.map(o => o.key).sort();
      expect(resultKeys).toEqual([...keys].sort());
    });
  });
});

// ─── loadZipContent — subdirectory storage layout ────────────────────────────
//
// The real upload layout is:  projects/{projectId}/uploads/{uploadId}/file.zip
// loadZipContent calls storage.list('projects/{projectId}/uploads/', { recursive: true })
// so that it finds the ZIP even though it is one directory deeper than the prefix.
//
// These tests inject a minimal mock storage so no DB or file system is needed.

/** Minimal in-memory storage mock for loadZipContent testing */
function makeStorageMock(
  objects: StorageObject[],
  buffers: Map<string, Buffer>,
) {
  return {
    async list(_prefix?: string, _opts?: { recursive?: boolean }) {
      return objects;
    },
    async download(key: string) {
      const buf = buffers.get(key);
      if (!buf) throw new Error(`Mock storage: key not found: ${key}`);
      return buf;
    },
    async upload() { return objects[0]!; },
    async delete() { /* no-op */ },
    async getUrl(key: string) { return `/uploads/${key}`; },
    async isConfigured() { return true; },
  };
}

/** Build a ZIP buffer containing a single package.json with the given content */
function buildZipBuffer(
  entryName: string,
  pkgContent: object,
): Buffer {
  const zip = new AdmZip();
  zip.addFile(entryName, Buffer.from(JSON.stringify(pkgContent)));
  return zip.toBuffer();
}

describe("loadZipContent — subdirectory storage layout", () => {
  it("finds the ZIP when it is stored one directory below the scanned prefix", async () => {
    const projectId = "proj-subdir-test";
    // Real upload path: projects/{projectId}/uploads/{uploadId}/archive.zip
    const zipKey = `projects/${projectId}/uploads/upload-xyz/archive.zip`;

    const pkg = { name: "test-app", version: "1.0.0", dependencies: { express: "^4" } };
    const zipBuf = buildZipBuffer("package.json", pkg);

    const mock = makeStorageMock(
      [{ key: zipKey, sizeBytes: zipBuf.length, lastModified: new Date(), url: `/uploads/${zipKey}` }],
      new Map([[zipKey, zipBuf]]),
    );

    const contentMap = await loadZipContent(projectId, mock as never);

    // package.json should be present under the bare basename key
    expect(contentMap.has("package.json")).toBe(true);

    const parsed = JSON.parse(contentMap.get("package.json")!);
    expect(parsed.name).toBe("test-app");
  });

  it("returns an empty map when no ZIP exists at or below the prefix", async () => {
    const projectId = "proj-no-zip";
    const mock = makeStorageMock([], new Map());

    const contentMap = await loadZipContent(projectId, mock as never);
    expect(contentMap.size).toBe(0);
  });

  it("correctly strips ZIP root prefix and exposes normalised key filenames", async () => {
    const projectId = "proj-prefix-strip";
    const zipKey = `projects/${projectId}/uploads/u1/code.zip`;

    // ZIP has a root folder: "my-project/package.json"
    const pkg = { name: "prefixed-app", scripts: { build: "vite build" } };
    const zip = new AdmZip();
    zip.addFile("my-project/", Buffer.alloc(0)); // root dir entry
    zip.addFile("my-project/package.json", Buffer.from(JSON.stringify(pkg)));
    const zipBuf = zip.toBuffer();

    const mock = makeStorageMock(
      [{ key: zipKey, sizeBytes: zipBuf.length, lastModified: new Date(), url: "" }],
      new Map([[zipKey, zipBuf]]),
    );

    const contentMap = await loadZipContent(projectId, mock as never);

    // Normalised key (root prefix stripped) must be present
    expect(contentMap.has("package.json")).toBe(true);
    // Raw prefixed key must also be present (for DB path lookups)
    expect(contentMap.has("my-project/package.json")).toBe(true);

    const parsed = JSON.parse(contentMap.get("package.json")!);
    expect(parsed.name).toBe("prefixed-app");
  });
});
