import { pgTable, text, integer, jsonb, timestamp, real } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

// ─── Providers ────────────────────────────────────────────────────────────────

export const providersTable = pgTable("providers", {
  id:          text("id").primaryKey(),
  slug:        text("slug").notNull().unique(),
  type:        text("type").notNull(),          // ProviderType
  name:        text("name").notNull(),
  description: text("description").notNull().default(""),
  website:     text("website").notNull().default(""),
  status:      text("status").notNull().default("active"),  // ProviderStatus
  logoUrl:     text("logo_url").notNull().default(""),
  tags:        jsonb("tags").notNull().default([]),

  // Knowledge Model (rich metadata as JSONB)
  supportedFrameworks:  jsonb("supported_frameworks").notNull().default([]),
  supportedLanguages:   jsonb("supported_languages").notNull().default([]),
  supportedDatabases:   jsonb("supported_databases").notNull().default([]),
  regions:              jsonb("regions").notNull().default([]),
  scalingModel:         text("scaling_model").notNull().default(""),
  envVarPatterns:       jsonb("env_var_patterns").notNull().default([]),
  secretsSupport:       text("secrets_support").notNull().default(""),

  // Limits (real/integer for numerics, text for labels)
  freeTierAvailable:   text("free_tier_available").notNull().default("false"),
  storageGb:           real("storage_gb"),
  bandwidthGb:         real("bandwidth_gb"),
  buildMinutes:        integer("build_minutes"),
  memoryMb:            integer("memory_mb"),
  cpuCores:            real("cpu_cores"),
  execTimeoutSec:      integer("exec_timeout_sec"),
  requestTimeoutSec:   integer("request_timeout_sec"),

  // Features
  customDomainsSupport: text("custom_domains_support").notNull().default("true"),
  sslSupport:           text("ssl_support").notNull().default("true"),
  monitoringBuiltin:    text("monitoring_builtin").notNull().default("false"),

  // Intelligence
  knownLimitations: jsonb("known_limitations").notNull().default([]),
  knownAdvantages:  jsonb("known_advantages").notNull().default([]),
  pricing:          jsonb("pricing").notNull().default({}),

  version:   integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── Provider Capabilities ────────────────────────────────────────────────────

export const providerCapabilitiesTable = pgTable("provider_capabilities", {
  id:         text("id").primaryKey(),
  providerId: text("provider_id")
    .notNull()
    .references(() => providersTable.id, { onDelete: "cascade" }),
  name:       text("name").notNull(),
  category:   text("category").notNull(),   // e.g. "compute", "storage", "networking"
  value:      text("value").notNull(),
  unit:       text("unit").notNull().default(""),
  tier:       text("tier").notNull().default("free"),  // "free" | "paid" | "enterprise"
  notes:      text("notes").notNull().default(""),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── Provider Compatibility ───────────────────────────────────────────────────

export const providerCompatibilityTable = pgTable("provider_compatibility", {
  id:                   text("id").primaryKey(),
  providerId:           text("provider_id")
    .notNull()
    .references(() => providersTable.id, { onDelete: "cascade" }),
  projectId:            text("project_id").references(() => projectsTable.id, { onDelete: "cascade" }),
  compatibilityScore:   real("compatibility_score").notNull().default(0),
  deploymentConfidence: real("deployment_confidence").notNull().default(0),
  riskScore:            real("risk_score").notNull().default(0),
  recommendationScore:  real("recommendation_score").notNull().default(0),
  factors:              jsonb("factors").notNull().default([]),
  notes:                text("notes").notNull().default(""),
  createdAt:            timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── Provider Recommendations ─────────────────────────────────────────────────

export const providerRecommendationsTable = pgTable("provider_recommendations", {
  id:          text("id").primaryKey(),
  projectId:   text("project_id").references(() => projectsTable.id, { onDelete: "cascade" }),
  providerType: text("provider_type").notNull(),
  rankings:    jsonb("rankings").notNull().default([]),  // [{providerId, score, reasoning}]
  topPickId:   text("top_pick_id"),
  reasoning:   text("reasoning").notNull().default(""),
  createdAt:   timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── Provider Version History ─────────────────────────────────────────────────

export const providerVersionHistoryTable = pgTable("provider_version_history", {
  id:         text("id").primaryKey(),
  providerId: text("provider_id")
    .notNull()
    .references(() => providersTable.id, { onDelete: "cascade" }),
  version:    integer("version").notNull(),
  changes:    jsonb("changes").notNull().default({}),
  changedBy:  text("changed_by").notNull().default("system"),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── Types ────────────────────────────────────────────────────────────────────

export type Provider           = typeof providersTable.$inferSelect;
export type NewProvider        = typeof providersTable.$inferInsert;
export type ProviderCapability = typeof providerCapabilitiesTable.$inferSelect;
export type NewProviderCapability = typeof providerCapabilitiesTable.$inferInsert;
export type ProviderCompatibility = typeof providerCompatibilityTable.$inferSelect;
export type NewProviderCompatibility = typeof providerCompatibilityTable.$inferInsert;
export type ProviderRecommendation = typeof providerRecommendationsTable.$inferSelect;
export type NewProviderRecommendation = typeof providerRecommendationsTable.$inferInsert;
export type ProviderVersionHistory = typeof providerVersionHistoryTable.$inferSelect;
export type NewProviderVersionHistory = typeof providerVersionHistoryTable.$inferInsert;
