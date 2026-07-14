/**
 * KnowledgeGraphService — public façade for the Knowledge Graph Engine.
 *
 * Responsibilities:
 * - Trigger graph builds (async, returns immediately)
 * - Load graphs (cache → DB → null)
 * - Execute queries
 * - Export in requested format
 *
 * Auto-triggered by the AnalysisCompleted event (wired in index.ts).
 */

import { v4 as uuidv4 } from "uuid";
import { logger } from "../lib/logger";
import { eventBus } from "../core/events/event-bus";
import { intelligenceRepository } from "../repositories/intelligence-repository";
import { buildKnowledgeGraph } from "./graph-builder";
import { graphRepository } from "./graph-repository";
import { graphCache } from "./graph-cache";
import { graphQueryEngine } from "./graph-query-engine";
import { graphSerializer } from "./graph-serializer";
import type { IntelligenceReport } from "../intelligence/types";
import type {
  KnowledgeGraph,
  GraphQuery,
  GraphQueryResult,
  ExportFormat,
} from "./types";

export class KnowledgeGraphService {
  /**
   * Trigger a graph build for a project.
   * Returns immediately; build runs in the background.
   * Safe to call even if no completed intelligence record exists yet
   * (it will log a warning and return null graphId).
   */
  async triggerBuild(
    projectId: string,
    intelligenceId?: string,
  ): Promise<{ graphId: string | null }> {
    const intel =
      intelligenceId
        ? await intelligenceRepository.findById(intelligenceId)
        : await intelligenceRepository.findLatestByProject(projectId);

    if (!intel || intel.status !== "completed" || !intel.report) {
      logger.warn({ projectId, intelligenceId }, "No completed intelligence record — skipping graph build");
      return { graphId: null };
    }

    const graphId = uuidv4();
    const version = await graphRepository.getNextVersion(projectId);

    await graphRepository.create({
      id: graphId,
      projectId,
      version,
      status: "building",
      intelligenceId: intel.id,
    });

    // Fire-and-forget; errors are caught and recorded
    this._runBuild(graphId, projectId, version, intel.report as unknown as IntelligenceReport, intel.id)
      .catch(err => logger.error({ err, graphId, projectId }, "Graph build failed unexpectedly"));

    return { graphId };
  }

  /** Get the latest ready graph for a project (cache-first) */
  async getGraph(projectId: string): Promise<KnowledgeGraph | null> {
    const cached = graphCache.get(projectId);
    if (cached) return cached;

    const row = await graphRepository.findLatestByProject(projectId);
    if (!row || row.status !== "ready" || !row.graph) return null;

    const graph = row.graph as unknown as KnowledgeGraph;
    graphCache.set(projectId, graph);
    return graph;
  }

  /** Execute a named query against the latest graph */
  async queryGraph(
    projectId: string,
    query: GraphQuery,
  ): Promise<GraphQueryResult | null> {
    const graph = await this.getGraph(projectId);
    if (!graph) return null;
    return graphQueryEngine.execute(graph, query);
  }

  /** Export the latest graph in JSON, YAML, or Markdown */
  async exportGraph(
    projectId: string,
    format: ExportFormat,
  ): Promise<string | null> {
    const graph = await this.getGraph(projectId);
    if (!graph) return null;
    return graphSerializer.serialize(graph, format);
  }

  /** Version history (DB rows only, not hydrated graphs) */
  async getVersionHistory(projectId: string) {
    return graphRepository.findVersionHistory(projectId);
  }

  // ─── Internal ───────────────────────────────────────────────────────────────

  private async _runBuild(
    graphId: string,
    projectId: string,
    version: number,
    report: IntelligenceReport,
    intelligenceId: string,
  ): Promise<void> {
    try {
      eventBus.publish({
        type: "GraphBuildStarted",
        timestamp: new Date(),
        projectId,
        graphId,
      });

      const graph = buildKnowledgeGraph(graphId, version, report, intelligenceId);
      await graphRepository.setReady(graphId, graph);
      graphCache.set(projectId, graph);

      eventBus.publish({
        type: "GraphBuildCompleted",
        timestamp: new Date(),
        projectId,
        graphId,
        nodeCount: graph.nodes.length,
        relationshipCount: graph.relationships.length,
      });

      logger.info(
        { graphId, projectId, version, nodes: graph.nodes.length, rels: graph.relationships.length },
        "Knowledge graph built",
      );
    } catch (err) {
      const message = (err as Error).message ?? "Unknown error";
      await graphRepository.setFailed(graphId, message);

      eventBus.publish({
        type: "GraphBuildFailed",
        timestamp: new Date(),
        projectId,
        graphId,
        error: message,
      });

      logger.error({ err, graphId, projectId }, "Knowledge graph build failed");
    }
  }
}

export const knowledgeGraphService = new KnowledgeGraphService();
