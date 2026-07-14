import { pgTable, text, integer, jsonb, timestamp, real } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

export const workflowDefinitionsTable = pgTable("workflow_definitions", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  description: text("description").notNull().default(""),
  version: integer("version").notNull().default(1),
  steps: jsonb("steps").notNull().default([]),
  variables: jsonb("variables").notNull().default({}),
  tags: jsonb("tags").notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workflowRunsTable = pgTable("workflow_runs", {
  id: text("id").primaryKey(),
  definitionId: text("definition_id")
    .notNull()
    .references(() => workflowDefinitionsTable.id, { onDelete: "cascade" }),
  projectId: text("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
  status: text("status").notNull().default("pending"),
  currentStepIndex: integer("current_step_index").notNull().default(0),
  totalSteps: integer("total_steps").notNull().default(0),
  context: jsonb("context").notNull().default({}),
  variables: jsonb("variables").notNull().default({}),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workflowStepRunsTable = pgTable("workflow_step_runs", {
  id: text("id").primaryKey(),
  runId: text("run_id")
    .notNull()
    .references(() => workflowRunsTable.id, { onDelete: "cascade" }),
  stepId: text("step_id").notNull(),
  stepName: text("step_name").notNull(),
  stepIndex: integer("step_index").notNull(),
  stepType: text("step_type").notNull(),
  status: text("status").notNull().default("pending"),
  result: jsonb("result"),
  error: text("error"),
  attempts: integer("attempts").notNull().default(0),
  durationMs: integer("duration_ms"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workflowHistoryTable = pgTable("workflow_history", {
  id: text("id").primaryKey(),
  runId: text("run_id")
    .notNull()
    .references(() => workflowRunsTable.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  stepId: text("step_id"),
  payload: jsonb("payload").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Types
export type WorkflowDefinition = typeof workflowDefinitionsTable.$inferSelect;
export type NewWorkflowDefinition = typeof workflowDefinitionsTable.$inferInsert;
export type WorkflowRun = typeof workflowRunsTable.$inferSelect;
export type NewWorkflowRun = typeof workflowRunsTable.$inferInsert;
export type WorkflowStepRun = typeof workflowStepRunsTable.$inferSelect;
export type NewWorkflowStepRun = typeof workflowStepRunsTable.$inferInsert;
export type WorkflowHistory = typeof workflowHistoryTable.$inferSelect;
export type NewWorkflowHistory = typeof workflowHistoryTable.$inferInsert;
