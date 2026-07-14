// ──────────────────────────────────────────────────────────────────────────────
// Provider Plugin Interface
// Defines contracts for extending the Provider Intelligence Engine
// Plugin Pattern
// ──────────────────────────────────────────────────────────────────────────────

import type { ProviderMetadata, ProviderHealthStatus } from "../types";
import { providerRegistry } from "../provider-registry";
import { logger } from "../../lib/logger";

// ─── Plugin Contracts ─────────────────────────────────────────────────────────

export interface MetadataEnricherPlugin {
  readonly pluginId:    string;
  readonly providerId:  string;
  readonly version:     string;
  enrich(current: ProviderMetadata): Promise<Partial<ProviderMetadata>>;
}

export interface HealthCheckPlugin {
  readonly pluginId:   string;
  readonly providerId: string;
  readonly version:    string;
  checkHealth(): Promise<ProviderHealthStatus>;
}

export interface PricingPlugin {
  readonly pluginId:   string;
  readonly providerId: string;
  readonly version:    string;
  fetchCurrentPricing(): Promise<ProviderMetadata["pricing"]>;
}

export interface CapabilityPlugin {
  readonly pluginId:   string;
  readonly providerId: string;
  readonly version:    string;
  fetchCapabilities(): Promise<Array<{ name: string; category: string; value: string; unit: string; notes: string }>>;
}

export type ProviderPlugin =
  | MetadataEnricherPlugin
  | HealthCheckPlugin
  | PricingPlugin
  | CapabilityPlugin;

// ─── Plugin Registry ──────────────────────────────────────────────────────────

type PluginKind = "metadata" | "health" | "pricing" | "capability";

export class ProviderPluginRegistry {
  private readonly _plugins = new Map<string, ProviderPlugin[]>();

  register(kind: PluginKind, plugin: ProviderPlugin): void {
    const key = `${kind}:${plugin.providerId}`;
    const existing = this._plugins.get(key) ?? [];
    existing.push(plugin);
    this._plugins.set(key, existing);
    logger.info({ kind, pluginId: plugin.pluginId, providerId: plugin.providerId }, "ProviderPlugin registered");
  }

  getMetadataEnrichers(providerId: string): MetadataEnricherPlugin[] {
    return (this._plugins.get(`metadata:${providerId}`) ?? []) as MetadataEnricherPlugin[];
  }

  getHealthCheckers(providerId: string): HealthCheckPlugin[] {
    return (this._plugins.get(`health:${providerId}`) ?? []) as HealthCheckPlugin[];
  }

  getPricingPlugins(providerId: string): PricingPlugin[] {
    return (this._plugins.get(`pricing:${providerId}`) ?? []) as PricingPlugin[];
  }

  getCapabilityPlugins(providerId: string): CapabilityPlugin[] {
    return (this._plugins.get(`capability:${providerId}`) ?? []) as CapabilityPlugin[];
  }

  /**
   * Run all registered metadata enrichers for a provider and merge results.
   */
  async enrichProvider(providerId: string): Promise<void> {
    const enrichers = this.getMetadataEnrichers(providerId);
    if (!enrichers.length) return;

    const current = providerRegistry.getById(providerId);
    if (!current) return;

    let merged: Partial<ProviderMetadata> = {};
    for (const enricher of enrichers) {
      try {
        const patch = await enricher.enrich(current);
        merged = { ...merged, ...patch };
      } catch (err) {
        logger.error({ pluginId: enricher.pluginId, err }, "MetadataEnricher failed");
      }
    }

    if (Object.keys(merged).length > 0) {
      providerRegistry.update(providerId, merged);
    }
  }

  listAll(): { kind: string; pluginId: string; providerId: string }[] {
    const result: { kind: string; pluginId: string; providerId: string }[] = [];
    for (const [key, plugins] of this._plugins.entries()) {
      const [kind] = key.split(":");
      for (const p of plugins) {
        result.push({ kind, pluginId: p.pluginId, providerId: p.providerId });
      }
    }
    return result;
  }
}

export const providerPluginRegistry = new ProviderPluginRegistry();
