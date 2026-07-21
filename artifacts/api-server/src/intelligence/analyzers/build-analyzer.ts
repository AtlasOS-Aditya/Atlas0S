/**
 * Build Analyzer
 * Extracts build, start, dev, and install commands from package.json scripts.
 *
 * Monorepo-aware: when the root package.json has orchestration-style scripts
 * (turbo, pnpm -r, lerna, nx run-many …), it searches all child packageJsons
 * for the most likely frontend/deployable package and uses those scripts instead.
 *
 * Also detects the output directory from vite.config content or framework defaults.
 */
import type { DetectionContext, BuildResult, PackageJsonContent } from "../types";
import { detectPackageManager } from "../detectors/package-manager-detector";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Returns true when the command is a monorepo orchestration invocation rather
 * than a real build/start command for a single deployable artifact.
 *
 * Handles compound commands (e.g. "pnpm run typecheck && pnpm -r --if-present run build"):
 * the orchestration pattern may appear in any `&&`- or `||`-chained clause, not only
 * at the start of the string.
 */
function isOrchestration(cmd: string): boolean {
  const ORCHESTRATION =
    /^\s*(turbo|nx\s+run-many|lerna\s+run|pnpm\s+(run\s+)?(-r|--recursive|--filter)|yarn\s+workspaces\s+run)\b/;
  return cmd.split(/&&|\|\|/).some(clause => ORCHESTRATION.test(clause));
}

// Signals that indicate a package is likely a deployable frontend app
const FRONTEND_DEPS = [
  "react", "react-dom", "vue", "@vue/core",
  "@angular/core", "svelte", "solid-js",
  "@vitejs/plugin-react", "@vitejs/plugin-react-swc", "@vitejs/plugin-vue",
  "next", "nuxt", "nuxt3", "@remix-run/react", "gatsby", "astro",
];

/**
 * Scores a package.json for how likely it is to be the primary deployable
 * frontend app. Higher is better. Workspace-root markers score zero.
 */
function scoreFrontendPackage(pkg: PackageJsonContent): number {
  // Skip workspace roots (they have a `workspaces` field)
  if (pkg.workspaces) return 0;

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  let score = 0;

  for (const dep of FRONTEND_DEPS) {
    if (dep in allDeps) score += 2;
  }

  const buildScript = pkg.scripts?.["build"] ?? pkg.scripts?.["build:prod"];
  if (buildScript && !isOrchestration(buildScript)) score += 3;

  if (pkg.scripts?.["dev"] && !isOrchestration(pkg.scripts["dev"])) score += 1;

  return score;
}

/** Pick the best child package for build/start/dev analysis. */
function findFrontendPackage(packageJsons: PackageJsonContent[]): PackageJsonContent | null {
  let best: PackageJsonContent | null = null;
  let bestScore = 0;

  for (const pkg of packageJsons) {
    const s = scoreFrontendPackage(pkg);
    if (s > bestScore) {
      bestScore = s;
      best = pkg;
    }
  }

  return best;
}

/**
 * Infer the output/dist directory from vite config content or known framework
 * defaults. Returns null when no reliable signal is found.
 */
function detectOutputDir(
  contentMap: Map<string, string>,
  packageJsons: PackageJsonContent[],
): string | null {
  // 1. Parse vite.config for an explicit outDir
  const viteConfig =
    contentMap.get("vite.config.ts") ?? contentMap.get("vite.config.js");
  if (viteConfig) {
    const match = viteConfig.match(/outDir\s*:\s*['"`]([^'"`\n]+)['"`]/);
    if (match?.[1]) return match[1];
  }

  // 2. Aggregate all dep names across all packageJsons
  const allDeps = new Set<string>();
  for (const pkg of packageJsons) {
    Object.keys(pkg.dependencies ?? {}).forEach(d => allDeps.add(d));
    Object.keys(pkg.devDependencies ?? {}).forEach(d => allDeps.add(d));
  }

  // 3. Framework-specific defaults (ordered most-specific first)
  if (allDeps.has("next")) return ".next";
  if (allDeps.has("react-scripts")) return "build";
  if (allDeps.has("gatsby")) return "public";
  if (allDeps.has("@sveltejs/kit")) return ".svelte-kit/output";
  if (allDeps.has("nuxt") || allDeps.has("nuxt3")) return ".output";
  if (allDeps.has("astro")) return "dist";
  if (allDeps.has("@remix-run/react") || allDeps.has("@remix-run/node")) return "build";
  if (
    allDeps.has("vite") ||
    allDeps.has("@vitejs/plugin-react") ||
    allDeps.has("@vitejs/plugin-react-swc") ||
    allDeps.has("@vitejs/plugin-vue")
  ) return "dist";
  if (allDeps.has("@angular/core")) return "dist";
  if (allDeps.has("webpack") || allDeps.has("webpack-cli")) return "dist";

  return null;
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function analyzeBuild(ctx: DetectionContext): BuildResult {
  const root = ctx.rootPackageJson;
  const rootScripts = root?.scripts ?? {};

  const pm = detectPackageManager(ctx);
  const pmName = pm?.name ?? null;

  // Start with root scripts
  let buildCommand  = rootScripts["build"]   ?? rootScripts["build:prod"] ?? null;
  let startCommand  = rootScripts["start"]   ?? rootScripts["serve"]      ?? null;
  let devCommand    = rootScripts["dev"]     ?? rootScripts["develop"]    ?? rootScripts["watch"] ?? null;

  // Determine whether we need to fall back to a child package
  const needsBetter =
    !buildCommand ||
    isOrchestration(buildCommand) ||
    !startCommand ||
    isOrchestration(startCommand ?? "") ||
    !devCommand ||
    isOrchestration(devCommand ?? "");

  if (needsBetter && ctx.packageJsons.length > 1) {
    const frontend = findFrontendPackage(ctx.packageJsons);
    if (frontend) {
      const s = frontend.scripts ?? {};

      if (!buildCommand || isOrchestration(buildCommand)) {
        buildCommand = s["build"] ?? s["build:prod"] ?? buildCommand;
      }
      if (!startCommand || isOrchestration(startCommand ?? "")) {
        startCommand = s["start"] ?? s["serve"] ?? startCommand;
      }
      if (!devCommand || isOrchestration(devCommand ?? "")) {
        devCommand = s["dev"] ?? s["develop"] ?? s["watch"] ?? devCommand;
      }
    }
  }

  return {
    buildCommand:    buildCommand   ?? null,
    startCommand:    startCommand   ?? null,
    devCommand:      devCommand     ?? null,
    installCommand:  pmName ? `${pmName} install` : null,
    nodeVersion:     root?.engines?.node ?? null,
    packageManager:  pmName,
    outputDirectory: detectOutputDir(ctx.contentMap, ctx.packageJsons),
  };
}
