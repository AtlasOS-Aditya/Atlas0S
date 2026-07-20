/**
 * Webhook Debounce Pruner
 *
 * Removes orphaned rows from the `webhook_debounce` table — rows whose
 * project_id no longer corresponds to an existing project.
 *
 * Runs once on server startup, then repeats every 24 hours.  The interval is
 * intentionally the same as the delivery-log pruner so both housekeeping tasks
 * run on the same cadence with minimal operational overhead.
 *
 * Concurrency safety
 * ──────────────────
 * The underlying DELETE uses a single atomic `NOT IN` clause, so it is safe to
 * run while webhook processing is active.  A `markTriggered` call that races
 * with this pruner will at worst re-insert a row for a live project — a safe,
 * self-healing outcome that is corrected on the next push.
 */
import { logger } from "../lib/logger";
import { projectRepository } from "../repositories/project-repository";
import { webhookDebounceRepository } from "./webhook-debounce-repository";

const PRUNE_INTERVAL_MS = 24 * 60 * 60 * 1_000; // 24 hours

export function startDebouncePruner(): void {
  // Run immediately on startup, then on a 24-hour interval.
  runPrune();
  const handle = setInterval(runPrune, PRUNE_INTERVAL_MS);
  // Allow the process to exit even if this timer is still pending.
  handle.unref();
}

async function runPrune(): Promise<void> {
  try {
    const existingIds = await projectRepository.listAllIds();
    const deleted = await webhookDebounceRepository.pruneOrphaned(existingIds);
    logger.info(
      { deleted, liveProjects: existingIds.length },
      "[DebouncePruner] Pruned webhook_debounce table",
    );
  } catch (err) {
    // Never crash the server over a housekeeping task.
    logger.error({ err }, "[DebouncePruner] Failed to prune webhook_debounce");
  }
}
