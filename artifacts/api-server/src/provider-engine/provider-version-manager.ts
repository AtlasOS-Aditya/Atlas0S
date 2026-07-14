// ──────────────────────────────────────────────────────────────────────────────
// Provider Version Manager
// Tracks changes to provider metadata over time
// ──────────────────────────────────────────────────────────────────────────────

import { providerRepository } from "./provider-repository";
import { providerRegistry } from "./provider-registry";
import type { ProviderMetadata } from "./types";
import { logger } from "../lib/logger";

export interface VersionDiff {
  readonly providerId:  string;
  readonly fromVersion: number;
  readonly toVersion:   number;
  readonly fields:      string[];
  readonly changedAt:   Date;
}

export class ProviderVersionManager {

  /**
   * Apply an update to a provider, incrementing version and recording history.
   */
  async update(id: string, partial: Partial<Omit<ProviderMetadata, "id" | "slug" | "version">>): Promise<ProviderMetadata | undefined> {
    const existing = providerRegistry.getById(id);
    if (!existing) {
      logger.warn({ providerId: id }, "ProviderVersionManager: provider not found");
      return undefined;
    }

    const updated = providerRegistry.update(id, partial);
    if (!updated) return undefined;

    // Compute diff for history
    const changedFields = Object.keys(partial).filter((k) => {
      const key = k as keyof typeof partial;
      return JSON.stringify(existing[key as keyof ProviderMetadata]) !== JSON.stringify(partial[key]);
    });

    // Persist updated metadata
    await providerRepository.upsert(updated);

    // Record version history
    await providerRepository.recordVersion(id, updated.version, {
      changedFields,
      previousValues: changedFields.reduce<Record<string, unknown>>((acc, f) => {
        acc[f] = existing[f as keyof ProviderMetadata];
        return acc;
      }, {}),
    });

    logger.info({ providerId: id, version: updated.version, changedFields }, "Provider version updated");
    return updated;
  }

  /**
   * Get version history for a provider.
   */
  async getHistory(providerId: string) {
    return providerRepository.findVersionHistory(providerId);
  }

  /**
   * Diff two versions of a provider.
   */
  diff(before: ProviderMetadata, after: ProviderMetadata): VersionDiff {
    const fields = (Object.keys(after) as (keyof ProviderMetadata)[]).filter((k) =>
      JSON.stringify(before[k]) !== JSON.stringify(after[k])
    );
    return {
      providerId:   after.id,
      fromVersion:  before.version,
      toVersion:    after.version,
      fields:       fields as string[],
      changedAt:    new Date(),
    };
  }
}

export const providerVersionManager = new ProviderVersionManager();
