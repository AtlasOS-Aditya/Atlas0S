/**
 * GraphIndexer — O(1) lookup structures over a KnowledgeGraph.
 *
 * Build once after the graph is loaded; query many times.
 * Follows the Index Object pattern: a read-only view over the graph.
 */

import type { KnowledgeGraph, GraphNode, GraphRelationship, NodeType } from "./types";

export class GraphIndexer {
  private readonly _byId = new Map<string, GraphNode>();
  private readonly _byType = new Map<NodeType, GraphNode[]>();
  private readonly _outgoing = new Map<string, GraphRelationship[]>();
  private readonly _incoming = new Map<string, GraphRelationship[]>();

  constructor(graph: KnowledgeGraph) {
    this._build(graph);
  }

  // ─── Build ──────────────────────────────────────────────────────────────────

  private _build(graph: KnowledgeGraph): void {
    for (const node of graph.nodes) {
      this._byId.set(node.id, node);

      const bucket = this._byType.get(node.type) ?? [];
      bucket.push(node);
      this._byType.set(node.type, bucket);
    }

    for (const rel of graph.relationships) {
      const out = this._outgoing.get(rel.sourceId) ?? [];
      out.push(rel);
      this._outgoing.set(rel.sourceId, out);

      const inc = this._incoming.get(rel.targetId) ?? [];
      inc.push(rel);
      this._incoming.set(rel.targetId, inc);
    }
  }

  // ─── Query ──────────────────────────────────────────────────────────────────

  getById(id: string): GraphNode | undefined {
    return this._byId.get(id);
  }

  getByType(type: NodeType): GraphNode[] {
    return this._byType.get(type) ?? [];
  }

  getOutgoing(nodeId: string): GraphRelationship[] {
    return this._outgoing.get(nodeId) ?? [];
  }

  getIncoming(nodeId: string): GraphRelationship[] {
    return this._incoming.get(nodeId) ?? [];
  }

  /** All nodes directly connected to nodeId (both directions) */
  getNeighbors(nodeId: string): GraphNode[] {
    const ids = new Set<string>();

    for (const rel of this.getOutgoing(nodeId)) ids.add(rel.targetId);
    for (const rel of this.getIncoming(nodeId)) ids.add(rel.sourceId);

    return [...ids]
      .map(id => this._byId.get(id))
      .filter((n): n is GraphNode => n !== undefined);
  }

  /** Relationships between two specific nodes in either direction */
  getRelationshipsBetween(
    aId: string,
    bId: string,
  ): GraphRelationship[] {
    return [
      ...this.getOutgoing(aId).filter(r => r.targetId === bId),
      ...this.getIncoming(aId).filter(r => r.sourceId === bId),
    ];
  }
}
