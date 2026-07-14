/**
 * Deployment Readiness Schema
 *
 * Tables:
 *   readiness_reports     — per-project readiness snapshots
 *   deployment_questions  — smart questions generated per report
 *   question_answers      — user answers to questions
 *   deployment_summaries  — deployment summary snapshots
 */
import {
  pgTable,
  text,
  integer,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

// ─── Readiness Reports ────────────────────────────────────────────────────────

export const readinessReports = pgTable("readiness_reports", {
  id:           text("id").primaryKey(),
  projectId:    text("project_id").notNull(),
  overallScore: integer("overall_score").notNull().default(0),
  categories:   jsonb("categories").notNull().default([]),
  blockers:     jsonb("blockers").notNull().default([]),
  warnings:     jsonb("warnings").notNull().default([]),
  improvements: jsonb("improvements").notNull().default([]),
  checklist:    jsonb("checklist").notNull().default([]),
  generatedAt:  timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:    timestamp("updated_at",   { withTimezone: true }).notNull().defaultNow(),
});

// ─── Deployment Questions ─────────────────────────────────────────────────────

export const deploymentQuestions = pgTable("deployment_questions", {
  id:               text("id").primaryKey(),
  projectId:        text("project_id").notNull(),
  reportId:         text("report_id").notNull(),
  category:         text("category").notNull(),       // QuestionCategory
  question:         text("question").notNull(),
  reason:           text("reason").notNull(),
  priority:         text("priority").notNull(),       // QuestionPriority
  required:         text("required").notNull().default("true"),   // "true"/"false"
  suggestedDefault: text("suggested_default"),
  exampleAnswer:    text("example_answer").notNull().default(""),
  answered:         text("answered").notNull().default("false"),  // "true"/"false"
  answer:           text("answer"),
  createdAt:        timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  answeredAt:       timestamp("answered_at", { withTimezone: true }),
});

// ─── Deployment Summaries ─────────────────────────────────────────────────────

export const deploymentSummaries = pgTable("deployment_summaries", {
  id:                      text("id").primaryKey(),
  projectId:               text("project_id").notNull(),
  reportId:                text("report_id").notNull(),
  detectedFrontend:        text("detected_frontend"),
  detectedBackend:         text("detected_backend"),
  detectedDatabase:        text("detected_database"),
  detectedOrm:             text("detected_orm"),
  detectedPackageManager:  text("detected_package_manager"),
  recommendedHosting:      text("recommended_hosting"),
  recommendedDatabase:     text("recommended_database"),
  estimatedMonthlyCost:    text("estimated_monthly_cost").notNull().default("Unknown"),
  estimatedDeploymentTime: text("estimated_deployment_time").notNull().default("Unknown"),
  deploymentConfidence:    integer("deployment_confidence").notNull().default(0),
  readinessScore:          integer("readiness_score").notNull().default(0),
  generatedAt:             timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});
