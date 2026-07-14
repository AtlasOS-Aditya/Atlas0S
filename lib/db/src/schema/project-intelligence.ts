import { pgTable, text, timestamp, pgEnum, json } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

export const intelligenceStatusEnum = pgEnum("intelligence_status", [
  "pending",
  "running",
  "completed",
  "failed",
]);

export const projectIntelligenceTable = pgTable("project_intelligence", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  status: intelligenceStatusEnum("status").notNull().default("pending"),
  /** JSON blob — IntelligenceReport when status=completed, null otherwise */
  report: json("report"),
  /** Error message when status=failed */
  error: text("error"),
  triggeredAt: timestamp("triggered_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type ProjectIntelligence = typeof projectIntelligenceTable.$inferSelect;
export type InsertProjectIntelligence =
  typeof projectIntelligenceTable.$inferInsert;
