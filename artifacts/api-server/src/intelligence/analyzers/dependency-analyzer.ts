/**
 * Dependency Analyzer
 * Parses package.json dependencies and checks for lockfile presence.
 */
import type { DetectionContext, DependencyResult, DependencyEntry } from "../types";

const LOCK_FILES = ["pnpm-lock.yaml","yarn.lock","package-lock.json","bun.lockb","bun.lock"];

export function analyzeDependencies(ctx: DetectionContext): DependencyResult {
  const pkg = ctx.rootPackageJson;
  const hasLockFile = LOCK_FILES.some(f => ctx.fileNames.has(f));

  const toDependencyEntries = (map?: Record<string, string>): DependencyEntry[] =>
    Object.entries(map ?? {}).map(([name, version]) => ({ name, version }));

  const production = toDependencyEntries(pkg?.dependencies);
  const development = toDependencyEntries(pkg?.devDependencies);

  return {
    production,
    development,
    total: production.length + development.length,
    hasLockFile,
  };
}
