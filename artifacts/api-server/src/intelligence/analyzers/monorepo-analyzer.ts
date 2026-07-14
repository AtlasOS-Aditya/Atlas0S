/**
 * Monorepo Analyzer
 * Detects monorepo tools and enumerates workspace packages.
 */
import type { DetectionContext, MonorepoResult } from "../types";

function resolveWorkspaces(pkg: { workspaces?: string[] | { packages: string[] } } | null): string[] {
  if (!pkg?.workspaces) return [];
  if (Array.isArray(pkg.workspaces)) return pkg.workspaces;
  return pkg.workspaces.packages ?? [];
}

export function analyzeMonorepo(ctx: DetectionContext): MonorepoResult {
  // Tool detection
  let tool: string | null = null;
  if (ctx.fileNames.has("nx.json") || ctx.fileNames.has("workspace.json")) tool = "Nx";
  else if (ctx.fileNames.has("turbo.json")) tool = "TurboRepo";
  else if (ctx.fileNames.has("pnpm-workspace.yaml")) tool = "pnpm Workspace";
  else if (resolveWorkspaces(ctx.rootPackageJson).length > 0) tool = "Yarn/npm Workspaces";

  const isMonorepo = tool !== null;

  // Parse pnpm-workspace.yaml for package globs
  let workspaces: string[] = [];
  const pnpmYaml = ctx.contentMap.get("pnpm-workspace.yaml");
  if (pnpmYaml) {
    const matches = [...pnpmYaml.matchAll(/^\s*-\s*['"]?([^'"#\n]+)['"]?/gm)];
    workspaces = matches.map(m => m[1]?.trim()).filter(Boolean) as string[];
  } else {
    workspaces = resolveWorkspaces(ctx.rootPackageJson);
  }

  // Enumerate directories that look like packages/apps/libs
  const topDirs = new Set(
    ctx.files
      .filter(f => f.isDirectory && f.depth === 1)
      .map(f => f.name)
  );

  const apps: string[] = [];
  const libs: string[] = [];
  const packages: string[] = [];

  for (const dir of topDirs) {
    const lower = dir.toLowerCase();
    if (lower === "apps" || lower === "applications") {
      // Enumerate sub-dirs under apps/
      ctx.files
        .filter(f => f.isDirectory && f.depth === 2 && f.path.startsWith(dir + "/"))
        .forEach(f => apps.push(f.name));
    } else if (lower === "libs" || lower === "libraries" || lower === "packages") {
      ctx.files
        .filter(f => f.isDirectory && f.depth === 2 && f.path.startsWith(dir + "/"))
        .forEach(f => libs.push(f.name));
    }
  }

  // All top-level dirs with a package.json are packages
  for (const f of ctx.files) {
    if (!f.isDirectory && f.name === "package.json" && f.depth === 2) {
      const parts = f.path.split("/");
      if (parts[0]) packages.push(parts[0]);
    }
  }

  return { isMonorepo, tool, workspaces, packages, apps, libs };
}
