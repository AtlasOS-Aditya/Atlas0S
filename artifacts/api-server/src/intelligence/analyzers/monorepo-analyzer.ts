/**
 * Monorepo Analyzer
 * Detects monorepo tools, enumerates workspace packages, and identifies the
 * most likely primary deployable frontend app (BUG-005 fix).
 */
import type { DetectionContext, MonorepoResult, PackageJsonContent } from "../types";

function resolveWorkspaces(pkg: { workspaces?: string[] | { packages: string[] } } | null): string[] {
  if (!pkg?.workspaces) return [];
  if (Array.isArray(pkg.workspaces)) return pkg.workspaces;
  return pkg.workspaces.packages ?? [];
}

// Signals that a package is a deployable frontend app
const FRONTEND_DEP_SIGNALS = [
  "react", "react-dom", "vue", "@vue/core",
  "@angular/core", "svelte", "solid-js",
  "@vitejs/plugin-react", "@vitejs/plugin-react-swc", "@vitejs/plugin-vue",
  "next", "nuxt", "nuxt3", "@remix-run/react", "gatsby", "astro",
];

const ORCHESTRATION_RE =
  /^\s*(turbo|nx\s+run-many|lerna\s+run|pnpm\s+(run\s+)?(-r|--recursive|--filter)|yarn\s+workspaces\s+run)\b/;

function isOrchestration(cmd: string): boolean {
  return ORCHESTRATION_RE.test(cmd);
}

/**
 * Score a package.json for "how likely is this the primary deployable app?"
 * Workspace roots (which have a `workspaces` field) score 0.
 */
function scorePrimary(pkg: PackageJsonContent): number {
  if (pkg.workspaces) return 0;

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  let score = 0;

  for (const dep of FRONTEND_DEP_SIGNALS) {
    if (dep in allDeps) score += 2;
  }

  const buildScript = pkg.scripts?.["build"] ?? pkg.scripts?.["build:prod"];
  if (buildScript && !isOrchestration(buildScript)) score += 3;
  if (pkg.scripts?.["dev"] && !isOrchestration(pkg.scripts["dev"])) score += 1;

  return score;
}

export function analyzeMonorepo(ctx: DetectionContext): MonorepoResult {
  // ── Tool detection ────────────────────────────────────────────────────────
  let tool: string | null = null;
  if (ctx.fileNames.has("nx.json") || ctx.fileNames.has("workspace.json")) tool = "Nx";
  else if (ctx.fileNames.has("turbo.json")) tool = "TurboRepo";
  else if (ctx.fileNames.has("pnpm-workspace.yaml")) tool = "pnpm Workspace";
  else if (resolveWorkspaces(ctx.rootPackageJson).length > 0) tool = "Yarn/npm Workspaces";

  const isMonorepo = tool !== null;

  // ── Parse pnpm-workspace.yaml for package globs ───────────────────────────
  let workspaces: string[] = [];
  const pnpmYaml = ctx.contentMap.get("pnpm-workspace.yaml");
  if (pnpmYaml) {
    const matches = [...pnpmYaml.matchAll(/^\s*-\s*['"]?([^'"#\n]+)['"]?/gm)];
    workspaces = matches.map(m => m[1]?.trim()).filter(Boolean) as string[];
  } else {
    workspaces = resolveWorkspaces(ctx.rootPackageJson);
  }

  // ── Enumerate apps / libs under well-known top-level dirs ─────────────────
  const topDirs = new Set(
    ctx.files
      .filter(f => f.isDirectory && f.depth === 1)
      .map(f => f.name),
  );

  const apps: string[]     = [];
  const libs: string[]     = [];
  const packages: string[] = [];

  for (const dir of topDirs) {
    const lower = dir.toLowerCase();
    if (lower === "apps" || lower === "applications") {
      ctx.files
        .filter(f => f.isDirectory && f.depth === 2 && f.path.startsWith(dir + "/"))
        .forEach(f => apps.push(f.name));
    } else if (lower === "libs" || lower === "libraries" || lower === "packages") {
      ctx.files
        .filter(f => f.isDirectory && f.depth === 2 && f.path.startsWith(dir + "/"))
        .forEach(f => libs.push(f.name));
    }
  }

  // Flat packages at depth-2 (e.g. frontend/package.json)
  for (const f of ctx.files) {
    if (!f.isDirectory && f.name === "package.json" && f.depth === 2) {
      const parts = f.path.split("/");
      if (parts[0]) packages.push(parts[0]);
    }
  }

  // Also capture depth-3 package.json files (inside apps/ or packages/ dirs)
  for (const f of ctx.files) {
    if (!f.isDirectory && f.name === "package.json" && f.depth === 3) {
      const parts = f.path.split("/");
      // parts[1] is the package dir name (e.g. "web" in "apps/web/package.json")
      if (parts[1] && !packages.includes(parts[1])) {
        packages.push(parts[1]);
      }
    }
  }

  // ── Primary app detection (BUG-005) ──────────────────────────────────────
  let primaryApp: string | null = null;

  if (isMonorepo && ctx.packageJsons.length > 1) {
    let bestScore = 0;
    let bestPkg: PackageJsonContent | null = null;

    for (const pkg of ctx.packageJsons) {
      const s = scorePrimary(pkg);
      if (s > bestScore) {
        bestScore = s;
        bestPkg = pkg;
      }
    }

    // Use the package name field, or fall back to "unknown"
    if (bestPkg && bestScore > 0) {
      primaryApp = bestPkg.name ?? null;
    }
  }

  return { isMonorepo, tool, workspaces, packages, apps, libs, primaryApp };
}
