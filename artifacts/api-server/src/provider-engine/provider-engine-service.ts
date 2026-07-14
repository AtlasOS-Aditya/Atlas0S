// ──────────────────────────────────────────────────────────────────────────────
// Provider Engine Service — Public Façade
// Single entry point for all Provider Intelligence operations
// ──────────────────────────────────────────────────────────────────────────────

import type {
  ProviderMetadata,
  ProviderType,
  ProjectProfile,
  CompatibilityScore,
  ProviderComparisonResult,
  ProviderRecommendationResult,
  ProviderRanking,
} from "./types";
import { providerManager } from "./provider-manager";
import { providerRegistry, type ProviderFilter } from "./provider-registry";
import { providerCompatibilityEngine } from "./provider-compatibility-engine";
import { providerComparisonEngine } from "./provider-comparison-engine";
import { providerDiscovery } from "./provider-discovery";
import { providerCapabilityEngine } from "./provider-capability-engine";
import { providerHealthInterface } from "./provider-health-interface";
import { providerRepository } from "./provider-repository";
import { providerPluginRegistry } from "./plugins/plugin-interface";
import { logger } from "../lib/logger";

export class ProviderEngineService {
  private _initialized = false;

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  async initialize(): Promise<void> {
    if (this._initialized) return;
    const count = await providerManager.seed();
    this._initialized = true;
    logger.info({ count }, "ProviderEngineService initialized");
  }

  // ─── Discovery ────────────────────────────────────────────────────────────

  /**
   * List all providers, optionally filtered.
   */
  listProviders(filter?: ProviderFilter): ProviderMetadata[] {
    return providerManager.list(filter);
  }

  /**
   * Get a single provider by id or slug.
   */
  getProvider(idOrSlug: string): ProviderMetadata | undefined {
    return providerRegistry.getById(idOrSlug) ?? providerRegistry.getBySlug(idOrSlug);
  }

  /**
   * Get providers by type.
   */
  getByType(type: ProviderType): ProviderMetadata[] {
    return providerManager.listByType(type);
  }

  /**
   * Search providers.
   */
  search(query: string): ProviderMetadata[] {
    return providerManager.search(query);
  }

  /**
   * All provider types in the registry.
   */
  types(): ProviderType[] {
    return providerManager.types();
  }

  // ─── Compatibility ────────────────────────────────────────────────────────

  /**
   * Score all providers of a type against a project profile.
   */
  scoreCompatibility(type: ProviderType, profile: ProjectProfile): CompatibilityScore[] {
    const candidates = providerManager.listByType(type);
    return providerCompatibilityEngine.scoreAll(candidates, profile);
  }

  /**
   * Score a specific provider against a project profile.
   */
  scoreProvider(providerId: string, profile: ProjectProfile): CompatibilityScore | undefined {
    const provider = providerManager.get(providerId);
    if (!provider) return undefined;
    return providerCompatibilityEngine.score(provider, profile);
  }

  /**
   * Persist compatibility scores for a project.
   */
  async saveCompatibilityScores(scores: CompatibilityScore[], projectId?: string): Promise<void> {
    for (const score of scores) {
      await providerRepository.saveCompatibility(score, projectId);
    }
  }

  // ─── Comparison ───────────────────────────────────────────────────────────

  /**
   * Compare 2+ providers side-by-side.
   */
  compare(providerIds: string[]): ProviderComparisonResult {
    const providers = providerIds
      .map((id) => providerManager.get(id) ?? providerRegistry.getBySlug(id))
      .filter((p): p is ProviderMetadata => !!p);

    if (providers.length < 2) {
      throw new Error(`Need at least 2 valid provider IDs. Found: ${providers.length}`);
    }

    return providerComparisonEngine.compare(providers);
  }

  // ─── Recommendation ───────────────────────────────────────────────────────

  /**
   * Recommend top providers for a given type and project profile.
   */
  recommend(type: ProviderType, profile: ProjectProfile, topN = 3): ProviderRecommendationResult {
    const candidates = providerManager.listByType(type);
    const scored     = providerCompatibilityEngine.scoreAll(candidates, profile);
    const topScores  = scored.slice(0, topN);

    const rankings: ProviderRanking[] = topScores.map((s) => {
      const provider = providerManager.get(s.providerId)!;
      return {
        providerId:   s.providerId,
        providerName: s.providerName,
        score:        s.recommendationScore,
        reasoning:    s.summary,
        strengths:    provider.knownAdvantages.slice(0, 3),
        weaknesses:   provider.knownLimitations.slice(0, 2),
      };
    });

    const topPick = providerManager.get(rankings[0]?.providerId ?? "");
    if (!topPick) throw new Error("No providers found for type: " + type);

    const reasoning = `Based on framework compatibility, pricing, region coverage, and scaling model, ` +
      `${topPick.name} is the top pick for ${type} with a score of ${rankings[0].score}/100.`;

    return {
      providerType: type,
      projectId:    profile.projectId,
      rankings,
      topPick,
      reasoning,
    };
  }

  /**
   * Auto-discover provider needs for a project and return recommendations per type.
   */
  discover(profile: ProjectProfile) {
    return providerDiscovery.discover(profile);
  }

  /**
   * Build a project profile from raw dependency/framework data.
   */
  buildProfile(data: Parameters<typeof providerDiscovery["buildProfile"]>[0]): ProjectProfile {
    return providerDiscovery.buildProfile(data);
  }

  // ─── Capabilities ─────────────────────────────────────────────────────────

  /**
   * Extract structured capabilities from a provider.
   */
  getCapabilities(providerId: string) {
    const provider = providerManager.get(providerId);
    if (!provider) return [];
    return providerCapabilityEngine.extractCapabilities(provider);
  }

  /**
   * Get capability report for a provider vs a project profile.
   */
  capabilityReport(providerId: string, profile: ProjectProfile) {
    const provider = providerManager.get(providerId);
    if (!provider) return undefined;
    return providerCapabilityEngine.reportForProject(provider, profile);
  }

  // ─── Health ───────────────────────────────────────────────────────────────

  getHealth(type?: ProviderType) {
    if (type) return providerHealthInterface.reportForType(type);
    return providerHealthInterface.reportAll();
  }

  // ─── Plugins ──────────────────────────────────────────────────────────────

  plugins() {
    return providerPluginRegistry.listAll();
  }

  // ─── Stats ────────────────────────────────────────────────────────────────

  stats() {
    const all = providerManager.list();
    const byType: Record<string, number> = {};
    for (const p of all) byType[p.type] = (byType[p.type] ?? 0) + 1;
    return {
      total:    all.length,
      byType,
      withFreeTier: all.filter((p) => p.freeTierAvailable).length,
      types:    providerManager.types(),
      plugins:  providerPluginRegistry.listAll().length,
    };
  }
}

export const providerEngineService = new ProviderEngineService();
