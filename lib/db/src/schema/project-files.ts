import {
  pgTable,
  text,
  bigint,
  boolean,
  timestamp,
  integer,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects";

export const projectFilesTable = pgTable("project_files", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  uploadId: text("upload_id").notNull(),
  name: text("name").notNull(),
  path: text("path").notNull(),
  isDirectory: boolean("is_directory").notNull().default(false),
  extension: text("extension"),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
  depth: integer("depth").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertProjectFileSchema = createInsertSchema(
  projectFilesTable,
).omit({
  createdAt: true,
});

export const selectProjectFileSchema = createSelectSchema(projectFilesTable);

export type InsertProjectFile = z.infer<typeof insertProjectFileSchema>;
export type ProjectFile = typeof projectFilesTable.$inferSelect;
