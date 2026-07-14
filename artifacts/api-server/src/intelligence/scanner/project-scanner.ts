/**
 * Project Scanner
 * Builds ScanResult from already-indexed project files in the DB.
 * No I/O beyond what's already in memory.
 */
import type { ScanResult } from "../types";

type FileRow = {
  path: string;
  name: string;
  extension: string | null;
  isDirectory: boolean;
  sizeBytes: number;
  depth: number;
};

// Well-known config, lock, and build file names
const CONFIG_NAMES = new Set([
  "package.json","tsconfig.json","tsconfig.base.json","jsconfig.json",
  ".eslintrc","eslint.config.js","eslint.config.ts",
  ".prettierrc",".prettierrc.json",".prettierrc.js",
  "vite.config.ts","vite.config.js","webpack.config.js",
  "next.config.js","next.config.ts","next.config.mjs",
  "nuxt.config.js","nuxt.config.ts",
  "angular.json","svelte.config.js","astro.config.mjs",
  "tailwind.config.js","tailwind.config.ts",
  "drizzle.config.ts","drizzle.config.js",
  "jest.config.js","jest.config.ts","vitest.config.ts",
  ".babelrc","babel.config.js","babel.config.ts",
  "nx.json","turbo.json","pnpm-workspace.yaml",
  "docker-compose.yml","docker-compose.yaml",
  "Dockerfile","Dockerfile.prod",
  ".travis.yml",".github","vercel.json","netlify.toml",
  "pyproject.toml","setup.py","setup.cfg",
  "Cargo.toml","go.mod","composer.json","Gemfile",
]);

const LOCK_NAMES = new Set([
  "package-lock.json","pnpm-lock.yaml","yarn.lock","bun.lockb","bun.lock",
  "Cargo.lock","composer.lock","Gemfile.lock","poetry.lock",
  "go.sum","pip.lock",
]);

const BUILD_NAMES = new Set([
  "Makefile","Taskfile.yml","Taskfile.yaml",
  "Dockerfile","docker-compose.yml","docker-compose.yaml",
  ".github","Jenkinsfile",".gitlab-ci.yml",
  "pom.xml","build.gradle","build.gradle.kts",
]);

export function buildScanResult(files: FileRow[]): ScanResult {
  let fileCount = 0;
  let folderCount = 0;
  let totalSizeBytes = 0;
  const hiddenFiles: string[] = [];
  const configFiles: string[] = [];
  const lockFiles: string[] = [];
  const buildFiles: string[] = [];
  const extensionCounts: Record<string, number> = {};

  for (const f of files) {
    if (f.isDirectory) {
      folderCount++;
      continue;
    }
    fileCount++;
    totalSizeBytes += f.sizeBytes;

    if (f.name.startsWith(".")) hiddenFiles.push(f.path);
    if (CONFIG_NAMES.has(f.name)) configFiles.push(f.path);
    if (LOCK_NAMES.has(f.name)) lockFiles.push(f.path);
    if (BUILD_NAMES.has(f.name)) buildFiles.push(f.path);

    if (f.extension) {
      extensionCounts[f.extension] = (extensionCounts[f.extension] ?? 0) + 1;
    }
  }

  return {
    fileCount,
    folderCount,
    totalSizeBytes,
    hiddenFiles,
    configFiles,
    lockFiles,
    buildFiles,
    fileTypeBreakdown: extensionCounts,
  };
}
