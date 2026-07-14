/**
 * Deployment Runs Schema (Mission 11)
 *
 * Tables:
 *   deployment_runs      — one record per triggered deployment job
 *   deployment_run_logs  — append-only log lines per run
 */
import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";

// ─── Deployment Runs ──────────────────────────────────────────────────────────

export const deploymentRuns = pgTable("deployment_runs", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  planId: text("plan_id"),                         // optional — linked deployment plan
  status: text("status").notNull().default("queued"),
  // queued | preparing | deploying_frontend | deploying_backend
  // | connecting_database | completed | failed | cancelled

  triggeredAt: timestamp("triggered_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),

  // Results
  errorMessage: text("error_message"),
  frontendUrl: text("frontend_url"),
  backendUrl: text("back_end_url"),
  databaseUrl: text("database_url"),

  // Provider labels recorded at deploy time
  frontendProvider: text("frontend_provider"),
  backendProvider: text("back_end_provider"),
  databaseProvider: text("database_provider"),

  // Extra data (project name, plan confidence, etc.)
  metadata: jsonb("metadata"),
});

// ─── Deployment Run Logs ──────────────────────────────────────────────────────

export const deploymentRunLogs = pgTable("deployment_run_logs", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  step: text("step").notNull(),          // e.g. "validate", "frontend", "backend", "database"
  provider: text("provider"),            // "Vercel" | "Render" | "Neon" | null
  level: text("level").notNull().default("info"), // info | success | warning | error
  message: text("message").notNull(),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});
