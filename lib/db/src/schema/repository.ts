import { pgTable, text, timestamp, pgEnum, boolean } from "drizzle-orm/pg-core";

export const repositorySourceEnum = pgEnum("repository_source", ["zip", "github"]);
export const repositoryStatusEnum = pgEnum("repository_status", [
  "connected",
  "disconnected",
  "error",
]);

export const repositories = pgTable("repositories", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  source: repositorySourceEnum("source").notNull().default("zip"),
  repoName: text("repo_name"),
  repoOwner: text("repo_owner"),
  repoUrl: text("repo_url"),
  branch: text("branch").default("main"),
  defaultBranch: text("default_branch"),
  description: text("description"),
  isPrivate: boolean("is_private").default(false),
  status: repositoryStatusEnum("status").notNull().default("connected"),
  lastKnownSha: text("last_known_sha"),
  lastSyncedAt: timestamp("last_synced_at"),
  webhookSecret: text("webhook_secret"),
  connectedAt: timestamp("connected_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
