/**
 * Package Manager Detector
 */
import type { DetectedItem, DetectionContext } from "../types";

export function detectPackageManager(ctx: DetectionContext): DetectedItem | null {
  if (ctx.fileNames.has("pnpm-lock.yaml") || ctx.fileNames.has("pnpm-workspace.yaml")) {
    return { name: "pnpm", confidence: "high", evidence: "pnpm-lock.yaml" };
  }
  if (ctx.fileNames.has("bun.lockb") || ctx.fileNames.has("bun.lock")) {
    return { name: "bun", confidence: "high", evidence: "bun.lockb" };
  }
  if (ctx.fileNames.has("yarn.lock")) {
    return { name: "yarn", confidence: "high", evidence: "yarn.lock" };
  }
  if (ctx.fileNames.has("package-lock.json")) {
    return { name: "npm", confidence: "high", evidence: "package-lock.json" };
  }
  if (ctx.rootPackageJson?.scripts?.["install"]) {
    const install = ctx.rootPackageJson.scripts["install"];
    if (install.includes("pnpm")) return { name: "pnpm", confidence: "medium", evidence: "scripts.install" };
    if (install.includes("yarn")) return { name: "yarn", confidence: "medium", evidence: "scripts.install" };
  }
  if (ctx.fileNames.has("package.json")) {
    return { name: "npm", confidence: "low", evidence: "package.json" };
  }
  if (ctx.fileNames.has("requirements.txt") || ctx.fileNames.has("pyproject.toml")) {
    return { name: "pip", confidence: "high", evidence: "requirements.txt" };
  }
  if (ctx.fileNames.has("Cargo.toml")) {
    return { name: "cargo", confidence: "high", evidence: "Cargo.toml" };
  }
  if (ctx.fileNames.has("go.mod")) {
    return { name: "go modules", confidence: "high", evidence: "go.mod" };
  }
  if (ctx.fileNames.has("composer.json")) {
    return { name: "composer", confidence: "high", evidence: "composer.json" };
  }
  return null;
}
