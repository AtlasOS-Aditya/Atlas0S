import type { AIContext } from "../types";

interface CacheEntry {
  context: AIContext;
  expiresAt: number;
}

/** In-memory TTL cache for AIContext objects. Thread-safe for single-process use. */
export class ContextCache {
  private readonly store = new Map<string, CacheEntry>();

  constructor(private readonly ttlMs: number = 60 * 60 * 1000) {}

  get(projectId: string): AIContext | null {
    const entry = this.store.get(projectId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(projectId);
      return null;
    }
    return entry.context;
  }

  set(projectId: string, context: AIContext): void {
    this.store.set(projectId, { context, expiresAt: Date.now() + this.ttlMs });
  }

  invalidate(projectId: string): void {
    this.store.delete(projectId);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

export const contextCache = new ContextCache();
