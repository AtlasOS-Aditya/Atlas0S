// ──────────────────────────────────────────────────────────────────────────────
// Provider Health Interface
// Defines health checking contracts without making external API calls
// All health data is simulated / based on known status from metadata
// ──────────────────────────────────────────────────────────────────────────────

import type { ProviderMetadata, ProviderHealthStatus } from "./types";
import { providerRegistry } from "./provider-registry";

export interface HealthReport {
  readonly timestamp: Date;
  readonly statuses: ProviderHealthStatus[];
  readonly healthy:  number;
  readonly degraded: number;
  readonly unknown:  number;
}

export class ProviderHealthInterface {

  /**
   * Return health status based on provider metadata (no external calls).
   * Real health checks would require API keys — those are provider plugins.
   */
  statusFromMetadata(provider: ProviderMetadata): ProviderHealthStatus {
    let status: ProviderHealthStatus["status"];
    let message: string;

    if (provider.status === "deprecated") {
      status = "degraded";
      message = `${provider.name} is deprecated. Consider migrating.`;
    } else if (provider.status === "sunset") {
      status = "down";
      message = `${provider.name} has reached end-of-life.`;
    } else if (provider.status === "beta") {
      status = "degraded";
      message = `${provider.name} is in beta — expect instability.`;
    } else {
      status = "healthy";
      message = `${provider.name} is active and generally available.`;
    }

    return {
      providerId:   provider.id,
      providerName: provider.name,
      status,
      message,
      checkedAt:    new Date(),
    };
  }

  /**
   * Get health for all providers of a given type.
   */
  reportForType(type: ProviderMetadata["type"]): HealthReport {
    const providers = providerRegistry.listByType(type);
    const statuses  = providers.map((p) => this.statusFromMetadata(p));

    return {
      timestamp: new Date(),
      statuses,
      healthy:   statuses.filter((s) => s.status === "healthy").length,
      degraded:  statuses.filter((s) => s.status === "degraded").length,
      unknown:   statuses.filter((s) => s.status === "unknown").length,
    };
  }

  /**
   * Get health for all registered providers.
   */
  reportAll(): HealthReport {
    const providers = providerRegistry.list();
    const statuses  = providers.map((p) => this.statusFromMetadata(p));

    return {
      timestamp: new Date(),
      statuses,
      healthy:   statuses.filter((s) => s.status === "healthy").length,
      degraded:  statuses.filter((s) => s.status === "degraded").length,
      unknown:   statuses.filter((s) => s.status === "unknown").length,
    };
  }
}

export const providerHealthInterface = new ProviderHealthInterface();
