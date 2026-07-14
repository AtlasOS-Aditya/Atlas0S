/**
 * GraphQueryEngine — executes named queries against a KnowledgeGraph.
 *
 * Strategy Pattern: each GraphQueryType maps to a private strategy method.
 * Strategies return nodes; the engine enriches results with their direct
 * relationships and measures duration.
 */

import { GraphIndexer } from "./graph-indexer";
import type {
  KnowledgeGraph,
  GraphNode,
  GraphRelationship,
  GraphQuery,
  GraphQueryResult,
  NodeType,
} from "./types";

// ─── Framework classification mirrors graph-builder ───────────────────────────

const BACKEND_CATEGORIES = new Set(["backend"]);
const FRONTEND_CATEGORIES = new Set(["frontend", "fullstack"]);

// ─── Engine ───────────────────────────────────────────────────────────────────

export class GraphQueryEngine {
  execute(graph: KnowledgeGraph, query: GraphQuery): GraphQueryResult {
    const start = Date.now();
    const indexer = new GraphIndexer(graph);

    let nodes = this._resolve(graph, indexer, query);

    // Apply text search filter
    if (query.search) {
      const term = query.search.toLowerCase();
      nodes = nodes.filter(n =>
        n.label.toLowerCase().includes(term) ||
        Object.values(n.properties).some(
          v => typeof v === "string" && v.toLowerCase().includes(term),
        ),
      );
    }

    // Apply limit
    if (query.limit !== undefined && query.limit > 0) {
      nodes = nodes.slice(0, query.limit);
    }

    // Collect direct relationships for the matched nodes
    const nodeIds = new Set(nodes.map(n => n.id));
    const relationships: GraphRelationship[] = [];
    const relIds = new Set<string>();

    for (const nodeId of nodeIds) {
      for (const rel of indexer.getOutgoing(nodeId)) {
        if (!relIds.has(rel.id) && nodeIds.has(rel.targetId)) {
          relationships.push(rel);
          relIds.add(rel.id);
        }
      }
    }

    return {
      nodes,
      relationships,
      metadata: {
        queryType: query.type,
        resultCount: nodes.length,
        durationMs: Date.now() - start,
      },
    };
  }

  // ─── Strategy dispatch ──────────────────────────────────────────────────────

  private _resolve(
    graph: KnowledgeGraph,
    indexer: GraphIndexer,
    query: GraphQuery,
  ): GraphNode[] {
    switch (query.type) {
      case "all_nodes":
        return [...graph.nodes];

      case "frameworks":
        return indexer.getByType("Framework");

      case "backend":
        return indexer
          .getByType("Framework")
          .filter(n => BACKEND_CATEGORIES.has(n.properties["category"] as string));

      case "frontend":
        return indexer
          .getByType("Framework")
          .filter(n => FRONTEND_CATEGORIES.has(n.properties["category"] as string));

      case "databases":
        return indexer.getByType("Database");

      case "orms":
        return indexer.getByType("ORM");

      case "authentication":
        return indexer.getByType("Authentication");

      case "storage":
        return indexer.getByType("Storage");

      case "ai_providers":
        return indexer.getByType("AIProvider");

      case "languages":
        return indexer.getByType("Language");

      case "environment_variables":
        return indexer.getByType("EnvironmentVariable");

      case "build_commands":
        return [
          ...indexer.getByType("BuildCommand"),
          ...indexer.getByType("StartCommand"),
        ];

      case "docker":
        return indexer.getByType("Docker");

      case "services":
        return indexer.getByType("Service");

      case "configuration":
        return indexer.getByType("Configuration");

      case "dependencies":
        return [
          ...indexer.getByType("Package"),
          ...indexer.getByType("Dependency"),
        ];

      case "packages":
        return indexer.getByType("Package");

      case "apis":
        return [
          ...indexer.getByType("API"),
          ...indexer.getByType("Route"),
        ];

      case "health":
        return indexer.getByType("Project");

      default: {
        // If a nodeType filter was specified, fall back to it
        if (query.nodeType) {
          return indexer.getByType(query.nodeType as NodeType);
        }
        return [];
      }
    }
  }
}

export const graphQueryEngine = new GraphQueryEngine();
