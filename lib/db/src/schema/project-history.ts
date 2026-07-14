import { pgTable, text, timestamp, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects";

export const historyActionEnum = pgEnum("history_action", [
  "created",
  "renamed",
  "archived",
  "unarchived",
  "upload_added",
  "file_deleted",
]);

export const projectHistoryTable = pgTable("project_history", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  action: historyActionEnum("action").notNull(),
  description: text("description").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertProjectHistorySchema = createInsertSchema(
  projectHistoryTable,
).omit({
  createdAt: true,
});

export const selectProjectHistorySchema =
  createSelectSchema(projectHistoryTable);

export type InsertProjectHistory = z.infer<typeof insertProjectHistorySchema>;
export type ProjectHistory = typeof projectHistoryTable.$inferSelect;
