/**
 * Atlas OS — Configuration Schema
 *
 * Defines the full configuration shape for the platform using Zod.
 * All configuration flows through this schema — no raw process.env access
 * outside of config-loader.ts.
 */
import { z } from "zod";

// ─── Sub-schemas ─────────────────────────────────────────────────────────────

export const ServerConfigSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535).default(8080),
  host: z.string().default("0.0.0.0"),
  nodeEnv: z.enum(["development", "test", "production"]).default("development"),
  logLevel: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
});

export const DatabaseConfigSchema = z.object({
  url: z.string().url().optional(),
  poolMin: z.coerce.number().int().min(1).default(2),
  poolMax: z.coerce.number().int().min(1).default(10),
  sslEnabled: z.coerce.boolean().default(false),
});

export const StorageConfigSchema = z.object({
  provider: z.enum(["local", "s3", "r2", "gcs"]).default("local"),
  uploadsDir: z.string().default("uploads"),
  maxFileSizeBytes: z.coerce.number().int().default(50 * 1024 * 1024), // 50 MB
  allowedExtensions: z.string().default(".zip"),
});

export const SecurityConfigSchema = z.object({
  sessionSecret: z.string().min(16).optional(),
  jwtSecret: z.string().optional(),
  corsOrigins: z.string().default("*"),
  rateLimitWindowMs: z.coerce.number().int().default(60_000),
  rateLimitMaxRequests: z.coerce.number().int().default(200),
  uploadRateLimitMax: z.coerce.number().int().default(10),
});

export const PlatformConfigSchema = z.object({
  name: z.string().default("Atlas OS"),
  version: z.string().default("1.0.0"),
  environment: z.enum(["development", "staging", "production"]).default("development"),
  maintenanceMode: z.coerce.boolean().default(false),
});

// ─── Root Config Schema ───────────────────────────────────────────────────────

export const AtlasConfigSchema = z.object({
  server: ServerConfigSchema,
  database: DatabaseConfigSchema,
  storage: StorageConfigSchema,
  security: SecurityConfigSchema,
  platform: PlatformConfigSchema,
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;
export type DatabaseConfig = z.infer<typeof DatabaseConfigSchema>;
export type StorageConfig = z.infer<typeof StorageConfigSchema>;
export type SecurityConfig = z.infer<typeof SecurityConfigSchema>;
export type PlatformConfig = z.infer<typeof PlatformConfigSchema>;
export type AtlasConfig = z.infer<typeof AtlasConfigSchema>;
