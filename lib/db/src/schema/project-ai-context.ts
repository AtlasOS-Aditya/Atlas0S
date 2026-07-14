/**
 * Atlas OS — Project AI Context Schema
 *
 * Stores versioned AI context snapshots and decision records
 * produced by the AI Engine for each project.
 */
import { pgTable, text, timestamp, integer, jsonb, real } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

/** Versioned AI context snapshot */
export const projectAiContextTable = pgTable("project_ai_context", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  version: integer("version").notNull().default(1),
  /** Full AIContext JSON */
  context: jsonb("context"),
  /** "building" | "ready" | "failed" */
  status: text("status").notNull().default("building"),
  error: text("error"),
  builtAt: timestamp("built_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  /** Link back to the intelligence record */
  intelligenceId: text("intelligence_id"),
  /** Link back to the knowledge graph record */
  graphId: text("graph_id"),
});

export type ProjectAiContext = typeof projectAiContextTable.$inferSelect;
export type InsertProjectAiContext = typeof projectAiContextTable.$inferInsert;

/** Decision record — one per decision type per context */
export const projectDecisionTable = pgTable("project_decision", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  contextId: text("context_id").notNull(),
  /** Decision type: deployment | hosting | database | security | architecture | cost | performance | scalability | monitoring | migration */
  decisionType: text("decision_type").notNull(),
  /** Full DecisionResult JSON (decision + recommendations + explanation) */
  result: jsonb("result"),
  confidence: real("confidence"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ProjectDecision = typeof projectDecisionTable.$inferSelect;
export type InsertProjectDecision = typeof projectDecisionTable.$inferInsert;
