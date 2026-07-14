// ──────────────────────────────────────────────────────────────────────────────
// Provider Registry — in-memory store for provider metadata
// Factory Pattern + Registry Pattern
// ──────────────────────────────────────────────────────────────────────────────

import { BUILT_IN_PROVIDERS, PROVIDERS_BY_ID, PROVIDERS_BY_TYPE } from "./provider-metadata";
import type { ProviderMetadata, ProviderType, ProviderStatus } from "./types";

export interface ProviderFilter {
  readonly type?: ProviderType;
  readonly status?: ProviderStatus;
  readonly tags?: string[];
  readonly freeTierOnly?: boolean;
  readonly framework?: string;
  readonly language?: string;
}

export class ProviderRegistry {
  private readonly _providers = new Map<string, ProviderMetadata>(PROVIDERS_BY_ID);

  // ─── Read ───────────────────────────────────────────────────────────────────

  getById(id: string): ProviderMetadata | undefined {
    return this._providers.get(id);
  }

  getBySlug(slug: string): ProviderMetadata | undefined {
    for (const p of this._providers.values()) {
      if (p.slug === slug) return p;
    }
    return undefined;
  }

  list(filter?: ProviderFilter): ProviderMetadata[] {
    let results = [...this._providers.values()];

    if (filter?.type) {
      results = results.filter((p) => p.type === filter.type);
    }
    if (filter?.status) {
      results = results.filter((p) => p.status === filter.status);
    }
    if (filter?.freeTierOnly) {
      results = results.filter((p) => p.freeTierAvailable);
    }
    if (filter?.tags?.length) {
      results = results.filter((p) =>
        filter.tags!.every((t) => p.tags.includes(t))
      );
    }
    if (filter?.framework) {
      const fw = filter.framework.toLowerCase();
      results = results.filter((p) =>
        p.supportedFrameworks.some((f) => f.toLowerCase().includes(fw))
      );
    }
    if (filter?.language) {
      const lang = filter.language.toLowerCase();
      results = results.filter((p) =>
        p.supportedLanguages.some((l) => l.toLowerCase().includes(lang))
      );
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  listByType(type: ProviderType): ProviderMetadata[] {
    return (PROVIDERS_BY_TYPE[type] ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
  }

  types(): ProviderType[] {
    const seen = new Set<ProviderType>();
    for (const p of this._providers.values()) seen.add(p.type);
    return [...seen].sort();
  }

  count(): number {
    return this._providers.size;
  }

  // ─── Write (plugin registration) ────────────────────────────────────────────

  register(metadata: ProviderMetadata): void {
    this._providers.set(metadata.id, metadata);
  }

  update(id: string, partial: Partial<ProviderMetadata>): ProviderMetadata | undefined {
    const existing = this._providers.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...partial, id, version: existing.version + 1 } as ProviderMetadata;
    this._providers.set(id, updated);
    return updated;
  }

  unregister(id: string): boolean {
    return this._providers.delete(id);
  }

  // ─── Search ─────────────────────────────────────────────────────────────────

  search(query: string): ProviderMetadata[] {
    const q = query.toLowerCase();
    return [...this._providers.values()].filter((p) =>
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q)) ||
      p.type.toLowerCase().includes(q) ||
      p.supportedFrameworks.some((f) => f.toLowerCase().includes(q))
    );
  }
}

export const providerRegistry = new ProviderRegistry();

// Eagerly register all built-ins (already done via PROVIDERS_BY_ID, but explicit for clarity)
for (const p of BUILT_IN_PROVIDERS) {
  providerRegistry.register(p);
}
