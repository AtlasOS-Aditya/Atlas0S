/**
 * Delivery Log Pruner
 *
 * Keeps the `webhook_deliveries` table from growing unbounded by:
 *   1. Deleting rows older than 30 days (TTL sweep).
 *   2. Retaining only the latest 500 rows per repo (per-repo cap).
 *
 * Runs once on server startup, then repeats every 24 hours.
 */
import { logger } from "../lib/logger";
import { webhookDeliveryRepository } from "./webhook-delivery-repository";

const PRUNE_INTERVAL_MS = 24 * 60 * 60 * 1_000; // 24 hours

export function startDeliveryLogPruner(): void {
  // Run immediately on startup, then on a 24-hour interval.
  runPrune();
  const handle = setInterval(runPrune, PRUNE_INTERVAL_MS);
  // Allow the process to exit even if this timer is still pending.
  handle.unref();
}

async function runPrune(): Promise<void> {
  try {
    const { deletedByAge, deletedByCap } = await webhookDeliveryRepository.prune();
    logger.info(
      { deletedByAge, deletedByCap },
      "[DeliveryLogPruner] Pruned webhook_deliveries table",
    );
  } catch (err) {
    // Never crash the server over a housekeeping task.
    logger.error({ err }, "[DeliveryLogPruner] Failed to prune webhook_deliveries");
  }
}
