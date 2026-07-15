/**
 * Orphan Recovery — C-002
 *
 * Marks deployment runs that were in a non-terminal state when the server last
 * restarted as failed, so users are never left staring at a permanently
 * "In Progress" deployment.
 *
 * Designed to be called once during startup, before the HTTP server begins
 * accepting requests. Dependencies are injected so the function is fully
 * unit-testable without a live database.
 */

import { logger } from "../lib/logger";
import { deploymentRunRepository } from "./deployment-run-repository";
import type { DeploymentRunStatus } from "./types";

// ─── Constants ────────────────────────────────────────────────────────────────

/** How old (in ms) an in-progress run must be before it is considered orphaned. */
export const ORPHAN_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Error message written to every recovered run.
 * Surfaced directly to the user in the deployment detail view.
 */
export const ORPHAN_ERROR_MESSAGE =
  "Deployment interrupted — the server restarted while this deployment was in progress. Please retry.";

// ─── Repository interface (minimal surface for injection / testing) ───────────

export interface OrphanRecoveryRepository {
  findOrphaned(olderThan: Date): Promise<Array<{ id: string }>>;
  setStatus(
    id: string,
    status: DeploymentRunStatus,
    extra?: { errorMessage?: string; completedAt?: Date },
  ): Promise<void>;
}

// ─── Recovery function ────────────────────────────────────────────────────────

/**
 * Find all deployment runs in a non-terminal state whose `updated_at` timestamp
 * is older than ORPHAN_THRESHOLD_MS and mark them `failed`.
 *
 * Non-terminal states checked: preparing | deploying_frontend |
 *   deploying_backend | connecting_database
 *
 * @param repo  Repository implementation. Defaults to the production singleton.
 * @param now   Current timestamp. Injectable so tests can control the clock.
 * @returns     Number of runs that were successfully marked as failed.
 */
export async function recoverOrphanedRuns(
  repo: OrphanRecoveryRepository = deploymentRunRepository,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - ORPHAN_THRESHOLD_MS);

  // ── 1. Find orphaned runs ─────────────────────────────────────────────────
  let orphans: Array<{ id: string }>;
  try {
    orphans = await repo.findOrphaned(cutoff);
  } catch (err) {
    // Non-fatal: a DB error at startup should not prevent the server from
    // coming up. Log it and skip recovery — the worst outcome is that some
    // runs remain stuck, which is recoverable by a manual retry.
    logger.error({ err }, "Orphan recovery: failed to query orphaned runs — skipping");
    return 0;
  }

  if (orphans.length === 0) {
    logger.info("Orphan recovery: no orphaned deployment runs found");
    return 0;
  }

  logger.warn(
    { count: orphans.length },
    "Orphan recovery: found orphaned deployment run(s) — marking as failed",
  );

  // ── 2. Mark each run failed ───────────────────────────────────────────────
  let recovered = 0;
  for (const run of orphans) {
    try {
      await repo.setStatus(run.id, "failed", {
        errorMessage: ORPHAN_ERROR_MESSAGE,
        completedAt:  now,
      });
      logger.info({ runId: run.id }, "Orphan recovery: run marked as failed");
      recovered++;
    } catch (err) {
      // Per-run failure is non-fatal — continue with the remaining runs.
      logger.error({ err, runId: run.id }, "Orphan recovery: failed to update run — skipping");
    }
  }

  logger.info({ recovered, total: orphans.length }, "Orphan recovery: complete");
  return recovered;
}
