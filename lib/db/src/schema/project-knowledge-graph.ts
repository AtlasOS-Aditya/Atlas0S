/**
 * Atlas OS — Project Knowledge Graph Schema
 *
 * Stores the serialised KnowledgeGraph JSON produced by the Graph Engine.
 * One row per build; version increments on every rebuild so history is
 * preserved. The latest record for a project is the canonical graph.
 */

import { pgTable, text, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

export const projectKnowledgeGraphTable = pgTable("project_knowledge_graph", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  /** Monotonically increasing per project; starts at 1 */
  version: integer("version").notNull().default(1),
  /** Serialised KnowledgeGraph — status=ready only */
  graph: jsonb("graph"),
  /** Link back to the intelligence record that triggered this build */
  intelligenceId: text("intelligence_id"),
  /** "building" | "ready" | "failed" */
  status: text("status").notNull().default("building"),
  error: text("error"),
  builtAt: timestamp("built_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type ProjectKnowledgeGraph =
  typeof projectKnowledgeGraphTable.$inferSelect;
export type InsertProjectKnowledgeGraph =
  typeof projectKnowledgeGraphTable.$inferInsert;
