/**
 * AIEngineService — public façade for the AI Context & Decision Engine.
 *
 * Responsibilities:
 * - Build AI contexts (async, fire-and-forget)
 * - Cache and retrieve contexts
 * - Run the decision pipeline
 * - Persist contexts and decisions
 * - Publish lifecycle events
 */
import { v4 as uuidv4 } from "uuid";
import { logger } from "../lib/logger";
import { eventBus } from "../core/events/event-bus";
import { contextBuilder } from "./context/context-builder";
import { contextCache } from "./context/context-cache";
import { contextRepository } from "./context/context-repository";
import { contextVersioning } from "./context/context-versioning";
import { decisionEngine } from "./decision/decision-engine";
import { intelligenceRepository } from "../repositories/intelligence-repository";
import { knowledgeGraphService } from "../knowledge-graph/knowledge-graph-service";
import type { AIContext, DecisionResult } from "./types";
import type { IntelligenceReport } from "../intelligence/types";

export class AIEngineService {
  /**
   * Trigger an async context build for a project.
   * Returns immediately; the build runs in the background.
   */
  async triggerBuild(
    projectId: string,
    intelligenceId?: string,
  ): Promise<{ contextId: string | null }> {
    const intel = intelligenceId
      ? await intelligenceRepository.findById(intelligenceId)
      : await intelligenceRepository.findLatestByProject(projectId);

    if (!intel || intel.status !== "completed" || !intel.report) {
      logger.warn({ projectId }, "No completed intelligence — skipping AI context build");
      return { contextId: null };
    }

    const graph = await knowledgeGraphService.getGraph(projectId);
    const graphRow = graph ? { id: graph.id } : null;

    const contextId = uuidv4();
    const version = await contextVersioning.getNextVersion(projectId);

    await contextRepository.createContext({
      id: contextId,
      projectId,
      version,
      intelligenceId: intel.id,
      graphId: graphRow?.id ?? undefined,
    });

    this._runBuild(contextId, projectId, version, intel.report as unknown as IntelligenceReport, intel.id, graph?.id ?? null)
      .catch(err => logger.error({ err, contextId, projectId }, "AI context build failed unexpectedly"));

    return { contextId };
  }

  /** Get the latest ready AI context for a project (cache-first) */
  async getContext(projectId: string): Promise<AIContext | null> {
    const cached = contextCache.get(projectId);
    if (cached) return cached;

    const row = await contextRepository.findLatestContext(projectId);
    if (!row || !row.context) return null;

    const ctx = row.context as unknown as AIContext;
    contextCache.set(projectId, ctx);
    return ctx;
  }

  /** Get context build status */
  async getStatus(projectId: string) {
    return contextRepository.findContextStatus(projectId);
  }

  /** Run the full decision pipeline and persist results */
  async analyze(projectId: string): Promise<DecisionResult | null> {
    const ctx = await this.getContext(projectId);
    if (!ctx) return null;

    const result = await decisionEngine.analyze(ctx, ctx.id);
    await contextRepository.saveDecisions(projectId, ctx.id, result.decisions);

    eventBus.publish({
      type: "AIAnalysisCompleted",
      timestamp: new Date(),
      projectId,
      contextId: ctx.id,
      decisionCount: result.decisions.length,
      overallConfidence: result.overallConfidence,
    });

    return result;
  }

  /** Get stored decisions for a project */
  async getDecisions(projectId: string) {
    return contextRepository.findDecisions(projectId);
  }

  /** Context version history */
  async getHistory(projectId: string) {
    return contextRepository.findContextHistory(projectId);
  }

  /** Decision history */
  async getDecisionHistory(projectId: string) {
    return contextRepository.findDecisionHistory(projectId);
  }

  // ─── Internal ──────────────────────────────────────────────────────────────

  private async _runBuild(
    contextId: string,
    projectId: string,
    version: number,
    report: IntelligenceReport,
    intelligenceId: string,
    graphId: string | null,
  ): Promise<void> {
    try {
      eventBus.publish({
        type: "AIContextBuildStarted",
        timestamp: new Date(),
        projectId,
        contextId,
      });

      const graph = graphId ? await knowledgeGraphService.getGraph(projectId) : null;

      const ctx = contextBuilder.build({
        id: contextId,
        projectId,
        version,
        intelligenceId,
        graphId,
        report,
        graph,
      });

      await contextRepository.setContextReady(contextId, ctx);
      contextCache.set(projectId, ctx);

      // Auto-run decision analysis
      const result = await decisionEngine.analyze(ctx, contextId);
      await contextRepository.saveDecisions(projectId, contextId, result.decisions);

      eventBus.publish({
        type: "AIContextBuildCompleted",
        timestamp: new Date(),
        projectId,
        contextId,
        completenessScore: ctx.completenessScore,
        decisionCount: result.decisions.length,
      });

      logger.info({ contextId, projectId, version, completeness: ctx.completenessScore, decisions: result.decisions.length }, "AI context built");
    } catch (err) {
      const message = (err as Error).message ?? "Unknown error";
      await contextRepository.setContextFailed(contextId, message);

      eventBus.publish({
        type: "AIContextBuildFailed",
        timestamp: new Date(),
        projectId,
        contextId,
        error: message,
      });

      logger.error({ err, contextId, projectId }, "AI context build failed");
    }
  }
}

export const aiEngineService = new AIEngineService();
