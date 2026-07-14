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

/** Load content of key files from the stored ZIP */
async function loadZipContent(
  projectId: string,
): Promise<Map<string, string>> {
  const contentMap = new Map<string, string>();

  try {
    const storage = getStorage();
    const objects = await storage.list(`projects/${projectId}/uploads/`);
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
        // Use just the basename for fast lookup; store both
        contentMap.set(normalised, text);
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

  // Parse all package.json files found in content
  const packageJsons: PackageJsonContent[] = [];
  let rootPackageJson: PackageJsonContent | null = null;
  let rootDepth = Infinity;

  for (const f of dbFiles) {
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
      const ctx = await buildContext(projectId);
      const report = generateReport(projectId, projectName, ctx, startTime);

      await intelligenceRepository.setCompleted(analysisId, report);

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
