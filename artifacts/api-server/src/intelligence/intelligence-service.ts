/**
 * Intelligence Service
 * Orchestrates ZIP content loading, detection, analysis, and DB persistence.
 * All analysis runs asynchronously — callers receive an analysis ID immediately.
 */
import AdmZip from "adm-zip";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import { logger } from "../lib/logger";
import { projectRepository } from "../repositories/project-repository";
import { projectFilesRepository } from "../repositories/project-files-repository";
import { intelligenceRepository } from "../repositories/intelligence-repository";
import { pluginRegistry } from "../plugins/registry";
import { localStoragePlugin } from "../plugins/implementations/local-storage-plugin";
import type { IStorageProviderPlugin } from "../plugins/interfaces/storage-provider-plugin";
import { eventBus } from "../core/events/event-bus";
import { generateReport } from "./report-generator";
import type { DetectionContext, PackageJsonContent, ProjectIntelligenceStatus } from "./types";
import { repositoryService } from "../repository-connector/repository-service";
import { credentialRepository } from "../credential-vault/credential-repository";
import { getRepoTree, getFileContent, getBranchSha } from "../repository-connector/github-client";
import { repositoryRepository } from "../repository-connector/repository-repository";

export type { ProjectIntelligenceStatus };

// ─── Key files we load from the ZIP ──────────────────────────────────────────

/** Filenames whose content is useful for analysis */
const KEY_FILE_NAMES = new Set([
  "package.json",
  ".env",
  ".env.example",
  ".env.sample",
  ".env.template",
  "pnpm-workspace.yaml",
  "turbo.json",
  "nx.json",
  "workspace.json",
  "docker-compose.yml",
  "docker-compose.yaml",
  "Dockerfile",
  "requirements.txt",
  "pyproject.toml",
  "Cargo.toml",
  "go.mod",
  "composer.json",
  "Gemfile",
  "next.config.js",
  "next.config.ts",
  "next.config.mjs",
  "nuxt.config.js",
  "nuxt.config.ts",
  "svelte.config.js",
  "astro.config.mjs",
  ".gitignore",
  "angular.json",
  "vite.config.ts",
  "vite.config.js",
]);

function getStorage(): IStorageProviderPlugin {
  return pluginRegistry.get<IStorageProviderPlugin>("storage") ?? localStoragePlugin;
}

function safeParseJson<T>(content: string): T | null {
  try { return JSON.parse(content) as T; } catch { return null; }
}

/**
 * Load content of key files from the stored ZIP.
 * @param storageOverride - Optional storage plugin override (used in unit tests).
 * @internal The second parameter is exported for unit-testing only.
 */
export async function loadZipContent(
  projectId: string,
  storageOverride?: IStorageProviderPlugin,
): Promise<Map<string, string>> {
  const contentMap = new Map<string, string>();

  try {
    const storage = storageOverride ?? getStorage();
    const objects = await storage.list(`projects/${projectId}/uploads/`, { recursive: true });
    const zipObject = objects.find(o => o.key.toLowerCase().endsWith(".zip"));
    if (!zipObject) return contentMap;

    const zipBuffer = await storage.download(zipObject.key);
    const zip = new AdmZip(zipBuffer);
    const entries = zip.getEntries();

    // Detect root folder prefix (e.g. "my-project/package.json" → prefix "my-project/")
    let rootPrefix = "";
    const firstNonRoot = entries.find(e => {
      const name = e.entryName.replace(/\\/g, "/");
      return !name.startsWith("__MACOSX") && name.includes("/");
    });
    if (firstNonRoot) {
      const parts = firstNonRoot.entryName.replace(/\\/g, "/").split("/");
      // If ALL non-macos entries start with the same folder, strip it
      const candidate = parts[0] + "/";
      const allMatch = entries
        .filter(e => !e.entryName.startsWith("__MACOSX"))
        .every(e => e.entryName.replace(/\\/g, "/").startsWith(candidate) || e.entryName === candidate);
      if (allMatch) rootPrefix = candidate;
    }

    for (const entry of entries) {
      const rawPath = entry.entryName.replace(/\\/g, "/");
      if (entry.isDirectory || rawPath.startsWith("__MACOSX")) continue;

      const normalised = rootPrefix ? rawPath.slice(rootPrefix.length) : rawPath;
      const basename = path.basename(normalised);

      if (!KEY_FILE_NAMES.has(basename)) continue;

      try {
        const text = entry.getData().toString("utf-8");
        // Store under THREE keys so every lookup variant hits:
        //   1. normalised path ("artifacts/atlas-os/package.json") — for GitHub-based contexts
        //   2. rawPath ("atlas-os-project/artifacts/atlas-os/package.json") — matches the path
        //      stored in the DB by the upload service (which uses the raw ZIP entry name without
        //      stripping the root prefix), so contentMap.get(f.path) works for all nested files
        //   3. basename ("package.json") — fast single-file lookup; last-writer-wins (fallback only)
        contentMap.set(normalised, text);
        if (rawPath !== normalised) contentMap.set(rawPath, text);
        contentMap.set(basename, text);
      } catch {
        // binary file — skip
      }
    }
  } catch (err) {
    logger.warn({ err, projectId }, "Failed to load ZIP content for intelligence analysis");
  }

  return contentMap;
}

/** Build the DetectionContext from DB files and ZIP content */
async function buildContext(
  projectId: string,
): Promise<DetectionContext> {
  const dbFiles = await projectFilesRepository.findByProject(projectId);
  const contentMap = await loadZipContent(projectId);

  const filePaths = new Set(dbFiles.map(f => f.path));
  const fileNames = new Set(dbFiles.map(f => f.name));
  const extensions = new Map<string, number>();

  for (const f of dbFiles) {
    if (!f.isDirectory && f.extension) {
      extensions.set(f.extension, (extensions.get(f.extension) ?? 0) + 1);
    }
  }

  // Detect root prefix from DB file paths so we can strip it and look up
  // by the normalised key that loadZipContent reliably stores in contentMap.
  // Example: all DB paths start with "Atlas0S-replit-agent/" → prefix is that.
  // This guards against the case where AdmZip and yauzl report different raw
  // entry names, meaning contentMap.get(f.path) misses but the normalised key hits.
  let dbRootPrefix = "";
  {
    const candidate = dbFiles
      .map(f => f.path.split("/")[0] + "/")
      .find(Boolean);
    if (candidate) {
      const allMatch = dbFiles.every(
        f => f.path.startsWith(candidate) || f.path === candidate.slice(0, -1),
      );
      if (allMatch) dbRootPrefix = candidate;
    }
  }

  /** Look up file content by trying three keys in order:
   *  1. Full DB path  (works when AdmZip and yauzl agree on entry names)
   *  2. Prefix-stripped path  (works regardless — loadZipContent always stores this)
   *  3. Basename  (last-writer-wins fallback, used only when both above miss)
   */
  function getContent(f: { path: string; name: string }): string | undefined {
    return (
      contentMap.get(f.path) ??
      (dbRootPrefix ? contentMap.get(f.path.slice(dbRootPrefix.length)) : undefined) ??
      contentMap.get(f.name)
    );
  }

  // Parse all package.json files found in content
  const packageJsons: PackageJsonContent[] = [];
  let rootPackageJson: PackageJsonContent | null = null;
  let rootDepth = Infinity;

  for (const f of dbFiles) {
    if (f.name === "package.json" && !f.isDirectory) {
      const content = getContent(f);
      if (content) {
        const parsed = safeParseJson<PackageJsonContent>(content);
        if (parsed) {
          packageJsons.push(parsed);
          if (f.depth < rootDepth) {
            rootDepth = f.depth;
            rootPackageJson = parsed;
          }
        }
      }
    }
  }

  // Fall back to bare "package.json" key if no DB-pathed one was found
  if (!rootPackageJson) {
    const rawPkg = contentMap.get("package.json");
    if (rawPkg) {
      const parsed = safeParseJson<PackageJsonContent>(rawPkg);
      if (parsed) { rootPackageJson = parsed; packageJsons.push(parsed); }
    }
  }

  // Collect all dependency names across all package.json files
  const allDependencyNames = new Set<string>();
  for (const pkg of packageJsons) {
    for (const name of Object.keys(pkg.dependencies ?? {})) allDependencyNames.add(name);
    for (const name of Object.keys(pkg.devDependencies ?? {})) allDependencyNames.add(name);
    for (const name of Object.keys(pkg.peerDependencies ?? {})) allDependencyNames.add(name);
  }

  return {
    files: dbFiles.map(f => ({
      path: f.path,
      name: f.name,
      extension: f.extension,
      isDirectory: f.isDirectory,
      sizeBytes: f.sizeBytes,
      depth: f.depth,
    })),
    filePaths,
    fileNames,
    extensions,
    contentMap,
    packageJsons,
    rootPackageJson,
    allDependencyNames,
  };
}

// ─── GitHub context builder ───────────────────────────────────────────────────

export interface GitHubContextResult {
  context: DetectionContext;
  repoId: string;
  owner: string;
  name: string;
  branch: string;
  currentSha: string | null;
}

/**
 * Attempt to build a DetectionContext from a linked GitHub repository.
 * Returns null if no GitHub repo is linked, no credential is available,
 * or the GitHub API call fails — callers should fall back to buildContext().
 */
async function buildContextFromGitHub(
  projectId: string,
): Promise<GitHubContextResult | null> {
  try {
    // 1. Find a linked GitHub repository for this project
    const repos = await repositoryService.listForProject(projectId);
    const githubRepo = repos.find(r => r.source === "github" && r.repoOwner && r.repoName);
    if (!githubRepo) return null;

    // 2. Find any GitHub credential stored in the vault (credentials are global)
    const allCredentials = await credentialRepository.list();
    const githubCred = allCredentials.find(c => c.provider === "github");
    if (!githubCred) return null;

    const token = await credentialRepository.getDecryptedValue(githubCred.id);
    if (!token) return null;

    const owner = githubRepo.repoOwner!;
    const name = githubRepo.repoName!;
    const branch = githubRepo.branch ?? githubRepo.defaultBranch ?? "main";

    logger.info({ projectId, owner, repo: name, branch }, "Building intelligence context from GitHub");

    // 3. Fetch full file tree
    const tree = await getRepoTree(token, owner, name, branch);

    // 4. Convert tree entries into the DetectionContext file shape
    type CtxFile = DetectionContext["files"][0];
    const files: CtxFile[] = tree.map(entry => {
      const parts = entry.path.split("/");
      const fileName = parts[parts.length - 1];
      const isDir = entry.type === "tree";
      const extension = (!isDir && fileName.includes("."))
        ? "." + fileName.split(".").pop()!
        : null;
      return {
        path: entry.path,
        name: fileName,
        extension,
        isDirectory: isDir,
        sizeBytes: entry.size ?? 0,
        depth: parts.length,
      };
    });

    const filePaths = new Set(files.map(f => f.path));
    const fileNames = new Set(files.map(f => f.name));
    const extensions = new Map<string, number>();
    for (const f of files) {
      if (!f.isDirectory && f.extension) {
        extensions.set(f.extension, (extensions.get(f.extension) ?? 0) + 1);
      }
    }

    // 5. Fetch content for key files (in parallel, capped to avoid rate limits)
    const keyFiles = files.filter(
      f => !f.isDirectory && KEY_FILE_NAMES.has(f.name),
    );
    const contentMap = new Map<string, string>();

    await Promise.all(
      keyFiles.map(async f => {
        const content = await getFileContent(token, owner, name, f.path, branch);
        if (content !== null) {
          contentMap.set(f.path, content);
          contentMap.set(f.name, content); // basename shortcut
        }
      }),
    );

    // 6. Parse package.json files — same logic as buildContext()
    const packageJsons: PackageJsonContent[] = [];
    let rootPackageJson: PackageJsonContent | null = null;
    let rootDepth = Infinity;

    for (const f of files) {
      if (f.name === "package.json" && !f.isDirectory) {
        const content = contentMap.get(f.path) ?? contentMap.get("package.json");
        if (content) {
          const parsed = safeParseJson<PackageJsonContent>(content);
          if (parsed) {
            packageJsons.push(parsed);
            if (f.depth < rootDepth) {
              rootDepth = f.depth;
              rootPackageJson = parsed;
            }
          }
        }
      }
    }

    if (!rootPackageJson) {
      const raw = contentMap.get("package.json");
      if (raw) {
        const parsed = safeParseJson<PackageJsonContent>(raw);
        if (parsed) { rootPackageJson = parsed; packageJsons.push(parsed); }
      }
    }

    const allDependencyNames = new Set<string>();
    for (const pkg of packageJsons) {
      for (const n of Object.keys(pkg.dependencies ?? {})) allDependencyNames.add(n);
      for (const n of Object.keys(pkg.devDependencies ?? {})) allDependencyNames.add(n);
      for (const n of Object.keys(pkg.peerDependencies ?? {})) allDependencyNames.add(n);
    }

    // 7. Fetch the current HEAD SHA for change-detection (best-effort)
    const currentSha = await getBranchSha(token, owner, name, branch).catch(() => null);

    return {
      context: {
        files,
        filePaths,
        fileNames,
        extensions,
        contentMap,
        packageJsons,
        rootPackageJson,
        allDependencyNames,
      },
      repoId: githubRepo.id,
      owner,
      name,
      branch,
      currentSha,
    };
  } catch (err) {
    logger.warn({ err, projectId }, "GitHub context build failed — falling back to ZIP/DB");
    return null;
  }
}

// ─── Public service ───────────────────────────────────────────────────────────

export class IntelligenceService {
  /**
   * Trigger analysis for a project.
   * Returns immediately with the analysis record ID.
   * Analysis runs in background.
   */
  async triggerAnalysis(projectId: string): Promise<{ analysisId: string }> {
    const project = await projectRepository.findById(projectId);
    if (!project) throw new Error(`Project ${projectId} not found`);

    const analysisId = uuidv4();
    await intelligenceRepository.create({
      id: analysisId,
      projectId,
      status: "pending",
    });

    // Run async — do not await
    this._runAnalysis(analysisId, projectId, project.name).catch(err => {
      logger.error({ err, analysisId, projectId }, "Intelligence analysis failed unexpectedly");
    });

    return { analysisId };
  }

  /** Get the latest intelligence record for a project */
  async getLatest(projectId: string) {
    return intelligenceRepository.findLatestByProject(projectId);
  }

  /** Internal: run the full analysis pipeline */
  private async _runAnalysis(
    analysisId: string,
    projectId: string,
    projectName: string,
  ): Promise<void> {
    await intelligenceRepository.setRunning(analysisId);

    eventBus.publish({
      type: "AnalysisStarted",
      timestamp: new Date(),
      projectId,
      analysisId,
    });

    const startTime = Date.now();

    try {
      // Try GitHub-connected repo first (richer file tree + accurate content),
      // then fall back to uploaded ZIP / DB-stored files.
      const githubResult = await buildContextFromGitHub(projectId);
      const ctx = githubResult?.context ?? (await buildContext(projectId));

      const report = generateReport(projectId, projectName, ctx, startTime);

      await intelligenceRepository.setCompleted(analysisId, report);

      // Persist the SHA + sync timestamp so the poller can detect future changes
      if (githubResult?.currentSha) {
        repositoryRepository
          .updateSyncInfo(githubResult.repoId, githubResult.currentSha, new Date())
          .catch(err => logger.warn({ err }, "Failed to persist GitHub sync info"));
      }

      eventBus.publish({
        type: "AnalysisCompleted",
        timestamp: new Date(),
        projectId,
        analysisId,
        durationMs: report.analysisDurationMs,
        healthScore: report.health.overallScore,
      });

      logger.info({ analysisId, projectId, durationMs: report.analysisDurationMs, score: report.health.overallScore }, "Intelligence analysis complete");
    } catch (err) {
      const message = (err as Error).message ?? "Unknown error";
      await intelligenceRepository.setFailed(analysisId, message);

      eventBus.publish({
        type: "AnalysisFailed",
        timestamp: new Date(),
        projectId,
        analysisId,
        error: message,
      });

      logger.error({ err, analysisId, projectId }, "Intelligence analysis failed");
    }
  }
}

export const intelligenceService = new IntelligenceService();
