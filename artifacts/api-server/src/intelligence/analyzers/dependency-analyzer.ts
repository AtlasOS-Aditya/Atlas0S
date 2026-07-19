/**
 * Dependency Analyzer
 * Parses package.json dependencies and checks for lockfile presence.
 *
 * Monorepo-aware: aggregates dependencies across ALL packageJsons in the
 * context (deduplicating by name, skipping internal workspace:* references)
 * so that the count is accurate even when the workspace root package.json
 * has no direct dependencies of its own (BUG-010 fix).
 */
import type { DetectionContext, DependencyResult, DependencyEntry } from "../types";

const LOCK_FILES = ["pnpm-lock.yaml","yarn.lock","package-lock.json","bun.lockb","bun.lock"];

export function analyzeDependencies(ctx: DetectionContext): DependencyResult {
  const hasLockFile = LOCK_FILES.some(f => ctx.fileNames.has(f));

  // Aggregate unique deps across ALL package.json files.
  // workspace:* references are internal monorepo packages, not real deps.
  const prodMap  = new Map<string, string>();
  const devMap   = new Map<string, string>();

  for (const pkg of ctx.packageJsons) {
    for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
      if (!version.startsWith("workspace:") && !prodMap.has(name)) {
        prodMap.set(name, version);
      }
    }
    for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
      // Only add to dev if not already in prod (prod takes precedence)
      if (!version.startsWith("workspace:") && !prodMap.has(name) && !devMap.has(name)) {
        devMap.set(name, version);
      }
    }
  }

  const toEntries = (m: Map<string, string>): DependencyEntry[] =>
    [...m.entries()].map(([name, version]) => ({ name, version }));

  const production  = toEntries(prodMap);
  const development = toEntries(devMap);

  return {
    production,
    development,
    total: production.length + development.length,
    hasLockFile,
  };
}
