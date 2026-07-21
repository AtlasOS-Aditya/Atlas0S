import app from "./app";
import { logger } from "./lib/logger";
import { validateStartupEnv, EnvValidationError } from "./lib/startup-env";
import { recoverOrphanedRuns } from "./deployment-engine/orphan-recovery";
import { pluginLoader } from "./plugins/loader/plugin-loader";
import { localStoragePlugin } from "./plugins/implementations/local-storage-plugin";
import { eventBus } from "./core/events/event-bus";
import { healthRegistry } from "./core/health/health-registry";
import { ProcessLivenessCheck, MemoryHealthCheck } from "./core/health/health-check";
import { intelligenceService } from "./intelligence/intelligence-service";
import { startGitHubSyncPoller } from "./intelligence/github-sync-poller";
import { startDeliveryLogPruner } from "./repository-connector/delivery-log-pruner";
import { startDebouncePruner } from "./repository-connector/webhook-debounce-pruner";
import { knowledgeGraphService } from "./knowledge-graph/knowledge-graph-service";
import { aiEngineService } from "./ai-engine/ai-engine-service";
import { workflowEngineService } from "./workflow-engine/workflow-engine-service";
import { providerEngineService } from "./provider-engine/provider-engine-service";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// ─── Validate required environment variables ──────────────────────────────────
// Must run before any module that reads SESSION_SECRET (credential vault) or
// DATABASE_URL (Drizzle). Exits with a clear human-readable message on failure
// so operators know exactly what to fix before restarting the process.

try {
  validateStartupEnv();
} catch (err) {
  if (err instanceof EnvValidationError) {
    console.error("[FATAL] Atlas OS cannot start — invalid configuration:");
    for (const failure of err.failures) {
      console.error(`  • ${failure}`);
    }
  } else {
    console.error("[FATAL] Unexpected error during startup validation:", err);
  }
  process.exit(1);
}

// ─── Register health checks ───────────────────────────────────────────────────

healthRegistry.register(new ProcessLivenessCheck());
healthRegistry.register(new MemoryHealthCheck(512));

// ─── Register plugins ─────────────────────────────────────────────────────────
// All plugins are registered here. Sprint 2+ adds more concrete providers.

pluginLoader.register("storage", localStoragePlugin);

// ─── Auto-trigger intelligence analysis on ZIP extraction ─────────────────────

eventBus.subscribe("ZipExtracted", async (event) => {
  try {
    logger.info({ projectId: event.projectId }, "Auto-triggering intelligence analysis after ZIP extraction");
    await intelligenceService.triggerAnalysis(event.projectId);
  } catch (err) {
    logger.error({ err, projectId: event.projectId }, "Failed to auto-trigger intelligence analysis");
  }
});

// ─── Auto-trigger knowledge graph build on analysis completion ────────────────

eventBus.subscribe("AnalysisCompleted", async (event) => {
  try {
    logger.info({ projectId: event.projectId, analysisId: event.analysisId }, "Auto-triggering graph build after analysis");
    await knowledgeGraphService.triggerBuild(event.projectId, event.analysisId);
  } catch (err) {
    logger.error({ err, projectId: event.projectId }, "Failed to auto-trigger graph build");
  }
});

// ─── Auto-trigger AI context build on graph build completion ──────────────────

eventBus.subscribe("GraphBuildCompleted", async (event) => {
  try {
    logger.info({ projectId: event.projectId, graphId: event.graphId }, "Auto-triggering AI context build after graph completion");
    await aiEngineService.triggerBuild(event.projectId);
  } catch (err) {
    logger.error({ err, projectId: event.projectId }, "Failed to auto-trigger AI context build");
  }
});

// ─── Start server ─────────────────────────────────────────────────────────────

const server = app.listen(port, async (err?: Error) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  // ── Recover any deployment runs orphaned by a previous server restart ──────
  // Runs before plugin init and the server-ready log so the database is clean
  // before any new requests can trigger new deployments.
  await recoverOrphanedRuns();

  // Initialize all registered plugins after the server is bound
  await pluginLoader.initializeAll();

  // Initialize Provider Intelligence Engine (seeds 34 built-in providers)
  await providerEngineService.initialize();

  // Start background GitHub sync poller (checks for new commits every 30 min)
  startGitHubSyncPoller();

  // Start delivery log pruner (runs on startup + every 24 h)
  startDeliveryLogPruner();

  // Start debounce pruner — removes orphaned rows for deleted projects
  startDebouncePruner();

  logger.info({ port }, "Server listening");

  eventBus.publish({
    type: "SystemStarted",
    timestamp: new Date(),
    port,
  });
});

// ─── Graceful shutdown ────────────────────────────────────────────────────────

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutdown signal received");

  eventBus.publish({
    type: "SystemShuttingDown",
    timestamp: new Date(),
  });

  await pluginLoader.disposeAll();

  server.close(() => {
    logger.info("HTTP server closed");
    process.exit(0);
  });

  // Force exit after 10s if connections don't drain
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
