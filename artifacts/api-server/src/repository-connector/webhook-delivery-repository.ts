/**
 * Webhook Delivery Repository
 *
 * Writes and reads records from the `webhook_deliveries` table.
 * Only the last N deliveries per repo are meaningful for the UI.
 */
import { desc, eq, lt, sql } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import { webhookDeliveries } from "@workspace/db/schema";

export interface WebhookDeliveryRecord {
  id: string;
  repoFullName: string;
  ref: string | null;
  status: "accepted" | "ignored" | "rejected";
  reason: string;
  githubDeliveryId: string | null;
  receivedAt: string; // ISO-8601
}

export interface CreateDeliveryInput {
  repoFullName: string;
  ref?: string | null;
  status: "accepted" | "ignored" | "rejected";
  reason: string;
  githubDeliveryId?: string | null;
}

function rowToRecord(row: typeof webhookDeliveries.$inferSelect): WebhookDeliveryRecord {
  return {
    id: row.id,
    repoFullName: row.repoFullName,
    ref: row.ref ?? null,
    status: row.status as "accepted" | "ignored" | "rejected",
    reason: row.reason,
    githubDeliveryId: row.githubDeliveryId ?? null,
    receivedAt: row.receivedAt.toISOString(),
  };
}

export class WebhookDeliveryRepository {
  private static instance: WebhookDeliveryRepository;
  static getInstance(): WebhookDeliveryRepository {
    if (!WebhookDeliveryRepository.instance)
      WebhookDeliveryRepository.instance = new WebhookDeliveryRepository();
    return WebhookDeliveryRepository.instance;
  }

  /** Record an incoming delivery. Fire-and-forget safe — never throws. */
  async record(input: CreateDeliveryInput): Promise<void> {
    try {
      await db.insert(webhookDeliveries).values({
        id: uuidv4(),
        repoFullName: input.repoFullName,
        ref: input.ref ?? null,
        status: input.status,
        reason: input.reason,
        githubDeliveryId: input.githubDeliveryId ?? null,
        receivedAt: new Date(),
      });
    } catch (err) {
      // Never let delivery logging break the webhook handler
      console.error("[WebhookDeliveryRepository] Failed to record delivery:", err);
    }
  }

  /** Return the most recent deliveries for a given repo (owner/name). */
  async listByRepo(
    repoFullName: string,
    limit = 10,
  ): Promise<WebhookDeliveryRecord[]> {
    const rows = await db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.repoFullName, repoFullName))
      .orderBy(desc(webhookDeliveries.receivedAt))
      .limit(limit);
    return rows.map(rowToRecord);
  }

  /**
   * Prune old delivery rows to keep the table from growing unbounded.
   *
   * Two passes:
   *   1. TTL sweep  — delete rows older than 30 days.
   *   2. Per-repo cap — delete rows beyond the latest 500 per repo.
   *
   * Returns the number of rows deleted by each pass.
   * Never throws — callers (scheduler) catch errors themselves.
   */
  async prune(
    maxAgeDays = 30,
    maxRowsPerRepo = 500,
  ): Promise<{ deletedByAge: number; deletedByCap: number }> {
    // ── Pass 1: TTL sweep ──────────────────────────────────────────────────────
    const cutoff = new Date(Date.now() - maxAgeDays * 24 * 60 * 60 * 1_000);
    const ageResult = await db
      .delete(webhookDeliveries)
      .where(lt(webhookDeliveries.receivedAt, cutoff))
      .returning({ id: webhookDeliveries.id });
    const deletedByAge = ageResult.length;

    // ── Pass 2: Per-repo cap ───────────────────────────────────────────────────
    // Identify every row that is NOT among the latest `maxRowsPerRepo` for its
    // repo, then delete them.  Uses a window function so it works in one query.
    const capResult = await db.execute(sql`
      DELETE FROM webhook_deliveries
      WHERE id IN (
        SELECT id
        FROM (
          SELECT id,
                 ROW_NUMBER() OVER (
                   PARTITION BY repo_full_name
                   ORDER BY received_at DESC
                 ) AS rn
          FROM webhook_deliveries
        ) ranked
        WHERE rn > ${maxRowsPerRepo}
      )
      RETURNING id
    `);
    const deletedByCap = (capResult.rows ?? []).length;

    return { deletedByAge, deletedByCap };
  }
}

export const webhookDeliveryRepository = WebhookDeliveryRepository.getInstance();
