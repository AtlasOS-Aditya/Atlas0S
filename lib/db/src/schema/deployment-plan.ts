import { pgTable, text, jsonb, integer, timestamp } from "drizzle-orm/pg-core";

export const deploymentPlansTable = pgTable("deployment_plans", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  status: text("status").notNull().default("draft"), // draft | ready | exported
  overallConfidence: integer("overall_confidence").notNull().default(0),
  readinessScore: integer("readiness_score").notNull().default(0),
  projectSummary: jsonb("project_summary"),
  recommendations: jsonb("recommendations"),
  steps: jsonb("steps"),
  envVars: jsonb("env_vars"),
  costEstimate: jsonb("cost_estimate"),
  risks: jsonb("risks"),
  generatedAt: timestamp("generated_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const deploymentPlanHistoryTable = pgTable("deployment_plan_history", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  planId: text("plan_id").notNull(),
  action: text("action").notNull(), // 'generated' | 'exported' | 'viewed'
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
