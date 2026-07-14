// ──────────────────────────────────────────────────────────────────────────────
// Provider Repository — Drizzle ORM persistence layer
// Repository Pattern
// ──────────────────────────────────────────────────────────────────────────────

import { eq, desc } from "drizzle-orm";
import { randomUUID } from "crypto";
import { db } from "@workspace/db";
import {
  providersTable,
  providerCapabilitiesTable,
  providerCompatibilityTable,
  providerRecommendationsTable,
  providerVersionHistoryTable,
  type Provider,
  type NewProvider,
  type ProviderCapability,
  type NewProviderCapability,
  type ProviderCompatibility,
  type NewProviderCompatibility,
  type ProviderRecommendation,
  type NewProviderRecommendation,
  type ProviderVersionHistory,
} from "@workspace/db/schema";
import type {
  ProviderMetadata,
  ProviderCapabilityData,
  CompatibilityScore,
  ProviderRecommendationResult,
  ProviderType,
} from "./types";

// ─── Row Mappers ──────────────────────────────────────────────────────────────

function rowToMetadata(row: Provider): ProviderMetadata {
  return {
    id:                   row.id,
    slug:                 row.slug,
    type:                 row.type as ProviderMetadata["type"],
    name:                 row.name,
    description:          row.description,
    website:              row.website,
    status:               row.status as ProviderMetadata["status"],
    logoUrl:              row.logoUrl,
    tags:                 (row.tags as string[]) ?? [],
    supportedFrameworks:  (row.supportedFrameworks as string[]) ?? [],
    supportedLanguages:   (row.supportedLanguages as string[]) ?? [],
    supportedDatabases:   (row.supportedDatabases as string[]) ?? [],
    regions:              (row.regions as string[]) ?? [],
    scalingModel:         row.scalingModel as ProviderMetadata["scalingModel"],
    envVarPatterns:       (row.envVarPatterns as string[]) ?? [],
    secretsSupport:       row.secretsSupport,
    freeTierAvailable:    row.freeTierAvailable === "true",
    storageGb:            row.storageGb ?? undefined,
    bandwidthGb:          row.bandwidthGb ?? undefined,
    buildMinutes:         row.buildMinutes ?? undefined,
    memoryMb:             row.memoryMb ?? undefined,
    cpuCores:             row.cpuCores ?? undefined,
    execTimeoutSec:       row.execTimeoutSec ?? undefined,
    requestTimeoutSec:    row.requestTimeoutSec ?? undefined,
    customDomainsSupport: row.customDomainsSupport === "true",
    sslSupport:           row.sslSupport === "true",
    monitoringBuiltin:    row.monitoringBuiltin === "true",
    knownLimitations:     (row.knownLimitations as string[]) ?? [],
    knownAdvantages:      (row.knownAdvantages as string[]) ?? [],
    pricing:              (row.pricing as ProviderMetadata["pricing"]),
    version:              row.version,
  };
}

function metadataToRow(meta: ProviderMetadata): NewProvider {
  return {
    id:                   meta.id,
    slug:                 meta.slug,
    type:                 meta.type,
    name:                 meta.name,
    description:          meta.description,
    website:              meta.website,
    status:               meta.status,
    logoUrl:              meta.logoUrl,
    tags:                 meta.tags as never,
    supportedFrameworks:  meta.supportedFrameworks as never,
    supportedLanguages:   meta.supportedLanguages as never,
    supportedDatabases:   meta.supportedDatabases as never,
    regions:              meta.regions as never,
    scalingModel:         meta.scalingModel,
    envVarPatterns:       meta.envVarPatterns as never,
    secretsSupport:       meta.secretsSupport,
    freeTierAvailable:    String(meta.freeTierAvailable),
    storageGb:            meta.storageGb ?? null,
    bandwidthGb:          meta.bandwidthGb ?? null,
    buildMinutes:         meta.buildMinutes ?? null,
    memoryMb:             meta.memoryMb ?? null,
    cpuCores:             meta.cpuCores ?? null,
    execTimeoutSec:       meta.execTimeoutSec ?? null,
    requestTimeoutSec:    meta.requestTimeoutSec ?? null,
    customDomainsSupport: String(meta.customDomainsSupport),
    sslSupport:           String(meta.sslSupport),
    monitoringBuiltin:    String(meta.monitoringBuiltin),
    knownLimitations:     meta.knownLimitations as never,
    knownAdvantages:      meta.knownAdvantages as never,
    pricing:              meta.pricing as never,
    version:              meta.version,
  };
}

function rowToCapability(row: ProviderCapability): ProviderCapabilityData {
  return {
    id:         row.id,
    providerId: row.providerId,
    name:       row.name,
    category:   row.category,
    value:      row.value,
    unit:       row.unit,
    tier:       row.tier as ProviderCapabilityData["tier"],
    notes:      row.notes,
  };
}

// ─── Repository ───────────────────────────────────────────────────────────────

export class ProviderRepository {

  // ── Provider CRUD ──────────────────────────────────────────────────────────

  async upsert(meta: ProviderMetadata): Promise<ProviderMetadata> {
    await db.insert(providersTable)
      .values(metadataToRow(meta))
      .onConflictDoUpdate({
        target: providersTable.id,
        set: {
          name:                 meta.name,
          description:          meta.description,
          tags:                 meta.tags as never,
          supportedFrameworks:  meta.supportedFrameworks as never,
          supportedLanguages:   meta.supportedLanguages as never,
          supportedDatabases:   meta.supportedDatabases as never,
          regions:              meta.regions as never,
          knownLimitations:     meta.knownLimitations as never,
          knownAdvantages:      meta.knownAdvantages as never,
          pricing:              meta.pricing as never,
          version:              meta.version,
          updatedAt:            new Date(),
        },
      });
    return meta;
  }

  async findById(id: string): Promise<ProviderMetadata | undefined> {
    const rows = await db
      .select()
      .from(providersTable)
      .where(eq(providersTable.id, id))
      .limit(1);
    return rows[0] ? rowToMetadata(rows[0]) : undefined;
  }

  async findAll(): Promise<ProviderMetadata[]> {
    const rows = await db.select().from(providersTable);
    return rows.map(rowToMetadata);
  }

  async findByType(type: ProviderType): Promise<ProviderMetadata[]> {
    const rows = await db
      .select()
      .from(providersTable)
      .where(eq(providersTable.type, type));
    return rows.map(rowToMetadata);
  }

  // ── Capabilities ───────────────────────────────────────────────────────────

  async upsertCapabilities(providerId: string, caps: Omit<ProviderCapabilityData, "id" | "providerId">[]): Promise<void> {
    if (!caps.length) return;
    const rows: NewProviderCapability[] = caps.map((c) => ({
      id:         randomUUID(),
      providerId,
      name:       c.name,
      category:   c.category,
      value:      c.value,
      unit:       c.unit,
      tier:       c.tier,
      notes:      c.notes,
    }));
    // Simple replace — delete existing then insert
    await db.delete(providerCapabilitiesTable).where(eq(providerCapabilitiesTable.providerId, providerId));
    await db.insert(providerCapabilitiesTable).values(rows);
  }

  async findCapabilities(providerId: string): Promise<ProviderCapabilityData[]> {
    const rows = await db
      .select()
      .from(providerCapabilitiesTable)
      .where(eq(providerCapabilitiesTable.providerId, providerId));
    return rows.map(rowToCapability);
  }

  // ── Compatibility ──────────────────────────────────────────────────────────

  async saveCompatibility(score: CompatibilityScore, projectId?: string): Promise<void> {
    const row: NewProviderCompatibility = {
      id:                   randomUUID(),
      providerId:           score.providerId,
      projectId:            projectId ?? null,
      compatibilityScore:   score.compatibilityScore,
      deploymentConfidence: score.deploymentConfidence,
      riskScore:            score.riskScore,
      recommendationScore:  score.recommendationScore,
      factors:              score.factors as never,
      notes:                score.summary,
    };
    await db.insert(providerCompatibilityTable).values(row);
  }

  async findCompatibility(providerId: string, projectId?: string): Promise<ProviderCompatibility[]> {
    const rows = await db
      .select()
      .from(providerCompatibilityTable)
      .where(eq(providerCompatibilityTable.providerId, providerId))
      .orderBy(desc(providerCompatibilityTable.createdAt));
    if (projectId) {
      return rows.filter((r) => r.projectId === projectId);
    }
    return rows;
  }

  // ── Recommendations ────────────────────────────────────────────────────────

  async saveRecommendation(rec: ProviderRecommendationResult): Promise<void> {
    const row: NewProviderRecommendation = {
      id:           randomUUID(),
      projectId:    rec.projectId ?? null,
      providerType: rec.providerType,
      rankings:     rec.rankings as never,
      topPickId:    rec.topPick.id,
      reasoning:    rec.reasoning,
    };
    await db.insert(providerRecommendationsTable).values(row);
  }

  async findRecommendations(projectId?: string): Promise<ProviderRecommendation[]> {
    const rows = await db
      .select()
      .from(providerRecommendationsTable)
      .orderBy(desc(providerRecommendationsTable.createdAt));
    if (projectId) {
      return rows.filter((r) => r.projectId === projectId);
    }
    return rows;
  }

  // ── Version History ────────────────────────────────────────────────────────

  async recordVersion(providerId: string, version: number, changes: Record<string, unknown>): Promise<void> {
    await db.insert(providerVersionHistoryTable).values({
      id:         randomUUID(),
      providerId,
      version,
      changes:    changes as never,
      changedBy:  "system",
    });
  }

  async findVersionHistory(providerId: string): Promise<ProviderVersionHistory[]> {
    return db
      .select()
      .from(providerVersionHistoryTable)
      .where(eq(providerVersionHistoryTable.providerId, providerId))
      .orderBy(desc(providerVersionHistoryTable.createdAt));
  }
}

export const providerRepository = new ProviderRepository();
