/**
 * GraphCache — in-memory LRU-style cache for KnowledgeGraph objects.
 *
 * Avoids rebuilding the graph on every request. TTL defaults to 1 hour.
 * Cache is per-project; a rebuild invalidates the project's entry.
 */

import type { KnowledgeGraph } from "./types";

const DEFAULT_TTL_MS = 60 * 60 * 1_000; // 1 hour

interface CacheEntry {
  readonly graph: KnowledgeGraph;
  readonly cachedAt: number;
  readonly ttlMs: number;
}

export class GraphCache {
  private readonly _store = new Map<string, CacheEntry>();

  get(projectId: string): KnowledgeGraph | null {
    const entry = this._store.get(projectId);
    if (!entry) return null;

    if (Date.now() - entry.cachedAt > entry.ttlMs) {
      this._store.delete(projectId);
      return null;
    }

    return entry.graph;
  }

  set(
    projectId: string,
    graph: KnowledgeGraph,
    ttlMs = DEFAULT_TTL_MS,
  ): void {
    this._store.set(projectId, {
      graph,
      cachedAt: Date.now(),
      ttlMs,
    });
  }

  invalidate(projectId: string): void {
    this._store.delete(projectId);
  }

  clear(): void {
    this._store.clear();
  }

  has(projectId: string): boolean {
    return this.get(projectId) !== null;
  }
}

/** Singleton cache shared across the process */
export const graphCache = new GraphCache();
