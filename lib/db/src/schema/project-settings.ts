import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const projectSettings = pgTable("project_settings", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().unique(),
  repositoryId: text("repository_id"),
  branch: text("branch"),
  deploymentTarget: text("deployment_target"),
  credentialId: text("credential_id"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
