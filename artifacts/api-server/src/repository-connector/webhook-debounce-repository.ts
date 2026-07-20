/**
 * Webhook Debounce Repository
 *
 * Provides a shared, persistent debounce guard backed by PostgreSQL so the
 * window survives process restarts and is consistent across multiple API-server
 * instances (horizontal scaling).
 *
 * Design
 * ──────
 * Each projectId occupies exactly one row (the table's primary key).  On every
 * accepted push we UPSERT the row with the current timestamp.  `isDebounced()`
 * reads the row and checks whether its timestamp is within DEBOUNCE_WINDOW_MS.
 *
 * No eager cleanup is needed: rows expire naturally when their timestamp ages
 * past the window.  A periodic vacuumer can prune old rows later (see task for
 * delivery-log pruning) but the table stays tiny in practice — one row per
 * project, updated in-place on every push.
 */
import { eq, notInArray } from "drizzle-orm";
import { db } from "@workspace/db";
import { webhookDebounce } from "@workspace/db/schema";
import { logger } from "../lib/logger";

export class WebhookDebounceRepository {
  private static instance: WebhookDebounceRepository;
  static getInstance(): WebhookDebounceRepository {
    if (!WebhookDebounceRepository.instance)
      WebhookDebounceRepository.instance = new WebhookDebounceRepository();
    return WebhookDebounceRepository.instance;
  }

  /**
   * Returns true if an analysis was triggered for `projectId` within
   * `windowMs` milliseconds of now.
   *
   * Falls back to `false` (allow the trigger) if the DB query fails — a
   * transient DB outage should not permanently suppress webhook processing.
   */
  async isDebounced(projectId: string, windowMs: number): Promise<boolean> {
    try {
      const rows = await db
        .select({ triggeredAt: webhookDebounce.triggeredAt })
        .from(webhookDebounce)
        .where(eq(webhookDebounce.projectId, projectId));

      if (rows.length === 0) return false;

      const ts = rows[0].triggeredAt;
      if (ts == null) return false; // NULL guard: last resort — schema enforces NOT NULL so this should never fire

      const elapsed = Date.now() - ts.getTime();
      return elapsed <= windowMs;
    } catch (err) {
      logger.warn(
        { err, projectId },
        "webhook-debounce: DB read failed — allowing trigger (fail-open)",
      );
      return false;
    }
  }

  /**
   * Records that an analysis was just triggered for `projectId`.
   *
   * Uses an INSERT … ON CONFLICT DO UPDATE so no prior row is required.
   * Swallows errors: a failure here at most allows an extra analysis run —
   * a safe degradation compared to blocking the webhook response.
   */
  async markTriggered(projectId: string): Promise<void> {
    try {
      await db
        .insert(webhookDebounce)
        .values({ projectId, triggeredAt: new Date() })
        .onConflictDoUpdate({
          target: webhookDebounce.projectId,
          set: { triggeredAt: new Date() },
        });
    } catch (err) {
      logger.warn(
        { err, projectId },
        "webhook-debounce: DB write failed — debounce not recorded for this trigger",
      );
    }
  }

  /**
   * Removes debounce rows whose project no longer exists.
   *
   * Pass the complete set of current project IDs.  Any row in
   * `webhook_debounce` whose `project_id` is not in that set is deleted.
   *
   * Edge cases
   * ──────────
   * • `existingProjectIds` is empty   → all rows are orphaned; delete every row.
   * • No orphaned rows exist           → zero rows deleted; no error.
   * • DB error                         → logged and 0 returned; never throws.
   *
   * Concurrency safety
   * ──────────────────
   * The DELETE runs as a single atomic statement.  A concurrent
   * `markTriggered` call that inserts a row for a live project between the
   * pruner's ID snapshot and this DELETE will at worst re-insert the row on
   * the next push — a safe, self-healing degradation.
   */
  async pruneOrphaned(existingProjectIds: string[]): Promise<number> {
    try {
      let deleted: { projectId: string }[];

      if (existingProjectIds.length === 0) {
        // No projects exist — every debounce row is orphaned.
        deleted = await db
          .delete(webhookDebounce)
          .returning({ projectId: webhookDebounce.projectId });
      } else {
        deleted = await db
          .delete(webhookDebounce)
          .where(notInArray(webhookDebounce.projectId, existingProjectIds))
          .returning({ projectId: webhookDebounce.projectId });
      }

      return deleted.length;
    } catch (err) {
      logger.warn(
        { err },
        "webhook-debounce: pruneOrphaned failed — orphaned rows not removed this cycle",
      );
      return 0;
    }
  }
}

export const webhookDebounceRepository = WebhookDebounceRepository.getInstance();
