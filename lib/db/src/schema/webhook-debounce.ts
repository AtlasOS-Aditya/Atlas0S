/**
 * Webhook Debounce Schema
 *
 * Stores the last time an analysis was triggered for each project via webhook,
 * so the debounce guard survives process restarts and works correctly across
 * multiple API-server instances (horizontal scaling).
 *
 * Each row is an upsert: on every accepted trigger we write (or overwrite)
 * the projectId row with the current timestamp.  Rows older than
 * DEBOUNCE_WINDOW_MS are treated as expired and never purged eagerly — they
 * are simply ignored on the next read and can be vacuumed by a periodic pruner
 * if the table ever grows large.
 */
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const webhookDebounce = pgTable("webhook_debounce", {
  /** The Atlas OS project ID that was triggered */
  projectId: text("project_id").primaryKey(),
  /** Wall-clock time of the last analysis trigger */
  triggeredAt: timestamp("triggered_at").notNull().defaultNow(),
});
