/**
 * Webhook Deliveries Schema
 *
 * Records every incoming GitHub webhook delivery so users can verify
 * the integration is working and diagnose failures without leaving Atlas OS.
 *
 * No sensitive data (payload bodies, raw secrets) is stored.
 */
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Status values:
 *   accepted  — signature verified, tracked branch matched, analysis triggered
 *   ignored   — valid delivery but not actionable (wrong event, wrong branch, unknown repo)
 *   rejected  — signature verification failed or missing secret
 */
export const webhookDeliveries = pgTable("webhook_deliveries", {
  id: text("id").primaryKey(),
  /** GitHub owner/name of the repository that sent the event, e.g. "acme/api" */
  repoFullName: text("repo_full_name").notNull(),
  /** The ref that was pushed, e.g. "refs/heads/main" */
  ref: text("ref"),
  /** accepted | ignored | rejected */
  status: text("status").notNull(),
  /** Human-readable explanation of the status */
  reason: text("reason").notNull(),
  /** GitHub delivery ID from X-GitHub-Delivery header (for cross-referencing) */
  githubDeliveryId: text("github_delivery_id"),
  /** When the delivery arrived at our server */
  receivedAt: timestamp("received_at").notNull().defaultNow(),
});
