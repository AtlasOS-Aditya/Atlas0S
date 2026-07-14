// ──────────────────────────────────────────────────────────────────────────────
// Provider Discovery
// Infers compatible providers from a project profile / intelligence data
// ──────────────────────────────────────────────────────────────────────────────

import type { ProviderMetadata, ProjectProfile, ProviderType } from "./types";
import { providerRegistry } from "./provider-registry";
import { providerCompatibilityEngine } from "./provider-compatibility-engine";

export interface DiscoveryResult {
  readonly projectId?: string;
  readonly byType: Record<ProviderType, ProviderMetadata[]>;
  readonly recommendations: Record<ProviderType, string | undefined>;  // type → top provider id
  readonly detectedTypes: ProviderType[];
}

export class ProviderDiscovery {

  /**
   * Given a project profile, discover compatible providers for each needed type.
   */
  discover(profile: ProjectProfile): DiscoveryResult {
    const detectedTypes = this._detectRequiredTypes(profile);

    const byType: Partial<Record<ProviderType, ProviderMetadata[]>> = {};
    const recommendations: Partial<Record<ProviderType, string>> = {};

    for (const type of detectedTypes) {
      const candidates = providerRegistry.listByType(type);
      const scored = providerCompatibilityEngine.scoreAll(candidates, profile);
      const sorted = scored
        .map((s) => providerRegistry.getById(s.providerId))
        .filter((p): p is ProviderMetadata => !!p);

      byType[type] = sorted;
      recommendations[type] = sorted[0]?.id;
    }

    return {
      projectId:       profile.projectId,
      byType:          byType as Record<ProviderType, ProviderMetadata[]>,
      recommendations: recommendations as Record<ProviderType, string | undefined>,
      detectedTypes,
    };
  }

  /**
   * Detect which provider types a project likely needs based on its profile.
   */
  private _detectRequiredTypes(profile: ProjectProfile): ProviderType[] {
    const types: ProviderType[] = ["hosting"];  // always needed

    if (profile.databases.length > 0) types.push("database");
    if (profile.hasAuth) types.push("auth");
    if (profile.hasStorage) types.push("storage");
    if (profile.hasAI) types.push("ai");
    if (profile.hasQueue) types.push("queue");
    if (profile.hasCache) types.push("cache");

    return types;
  }

  /**
   * Build a project profile from raw project intelligence data.
   */
  buildProfile(data: {
    projectId?: string;
    frameworks?: string[];
    languages?: string[];
    databases?: string[];
    dependencies?: string[];
    budget?: ProjectProfile["budget"];
    region?: string;
  }): ProjectProfile {
    const deps = (data.dependencies ?? []).map((d) => d.toLowerCase());

    const hasAuth    = deps.some((d) => d.includes("auth") || d.includes("jwt") || d.includes("clerk") || d.includes("passport"));
    const hasStorage = deps.some((d) => d.includes("s3") || d.includes("multer") || d.includes("storage") || d.includes("cloudinary"));
    const hasAI      = deps.some((d) => d.includes("openai") || d.includes("anthropic") || d.includes("langchain") || d.includes("ai") || d.includes("groq"));
    const hasQueue   = deps.some((d) => d.includes("bull") || d.includes("redis") || d.includes("queue") || d.includes("rabbitmq"));
    const hasCache   = deps.some((d) => d.includes("redis") || d.includes("cache") || d.includes("memcached"));

    return {
      projectId:  data.projectId,
      frameworks: data.frameworks ?? [],
      languages:  data.languages  ?? [],
      databases:  data.databases  ?? [],
      hasAuth,
      hasStorage,
      hasAI,
      hasQueue,
      hasCache,
      budget:     data.budget,
      region:     data.region,
    };
  }
}

export const providerDiscovery = new ProviderDiscovery();
