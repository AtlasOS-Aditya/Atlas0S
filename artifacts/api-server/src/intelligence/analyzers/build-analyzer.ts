/**
 * Build Analyzer
 * Extracts build, start, dev, and install commands from package.json scripts.
 */
import type { DetectionContext, BuildResult } from "../types";
import { detectPackageManager } from "../detectors/package-manager-detector";

export function analyzeBuild(ctx: DetectionContext): BuildResult {
  const pkg = ctx.rootPackageJson;
  const scripts = pkg?.scripts ?? {};

  const pm = detectPackageManager(ctx);
  const pmName = pm?.name ?? null;

  return {
    buildCommand:   scripts["build"]   ?? scripts["build:prod"] ?? null,
    startCommand:   scripts["start"]   ?? scripts["serve"]      ?? null,
    devCommand:     scripts["dev"]     ?? scripts["develop"]    ?? scripts["watch"] ?? null,
    installCommand: pmName ? `${pmName} install` : null,
    nodeVersion:    pkg?.engines?.node ?? null,
    packageManager: pmName,
  };
}
