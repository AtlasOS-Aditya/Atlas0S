// ──────────────────────────────────────────────────────────────────────────────
// Provider Manager
// Business logic layer — orchestrates registry + repository + version manager
// ──────────────────────────────────────────────────────────────────────────────

import { randomUUID } from "crypto";
import type { ProviderMetadata, ProviderType } from "./types";
import { providerRegistry, type ProviderFilter } from "./provider-registry";
import { providerRepository } from "./provider-repository";
import { providerVersionManager } from "./provider-version-manager";
import { logger } from "../lib/logger";

export class ProviderManager {

  /**
   * Load all built-in providers into DB (upsert on startup).
   */
  async seed(): Promise<number> {
    const all = providerRegistry.list();
    let count = 0;
    for (const meta of all) {
      try {
        await providerRepository.upsert(meta);
        count++;
      } catch (err) {
        logger.error({ providerId: meta.id, err }, "ProviderManager: failed to seed provider");
      }
    }
    logger.info({ count }, "ProviderManager: built-in providers seeded");
    return count;
  }

  /**
   * List providers with optional filter.
   */
  list(filter?: ProviderFilter): ProviderMetadata[] {
    return providerRegistry.list(filter);
  }

  /**
   * Get a single provider by id.
   */
  get(id: string): ProviderMetadata | undefined {
    return providerRegistry.getById(id);
  }

  /**
   * Get a single provider by slug.
   */
  getBySlug(slug: string): ProviderMetadata | undefined {
    return providerRegistry.getBySlug(slug);
  }

  /**
   * List providers by type.
   */
  listByType(type: ProviderType): ProviderMetadata[] {
    return providerRegistry.listByType(type);
  }

  /**
   * Get all provider types present in the registry.
   */
  types(): ProviderType[] {
    return providerRegistry.types();
  }

  /**
   * Search providers by name/tag/framework.
   */
  search(query: string): ProviderMetadata[] {
    return providerRegistry.search(query);
  }

  /**
   * Update metadata for a provider (plugin-driven or admin-driven).
   */
  async update(id: string, partial: Partial<Omit<ProviderMetadata, "id" | "slug" | "version">>): Promise<ProviderMetadata | undefined> {
    return providerVersionManager.update(id, partial);
  }

  /**
   * Register a custom/external provider at runtime.
   */
  async register(metadata: Omit<ProviderMetadata, "id" | "version">): Promise<ProviderMetadata> {
    const full: ProviderMetadata = { ...metadata as ProviderMetadata, id: randomUUID(), version: 1 };
    providerRegistry.register(full);
    await providerRepository.upsert(full);
    logger.info({ providerId: full.id, name: full.name }, "ProviderManager: custom provider registered");
    return full;
  }

  count(): number {
    return providerRegistry.count();
  }
}

export const providerManager = new ProviderManager();
