/**
 * deployment_run_logs.run_id — FK constraint integration test
 *
 * Verifies two invariants that together prove logs cannot be orphaned from a
 * deleted run:
 *
 *   1. INSERT guard — PostgreSQL rejects an INSERT into `deployment_run_logs`
 *      whose `run_id` does not exist in `deployment_runs` (FK error 23503).
 *
 *   2. Cascade-delete guard — deleting a parent `deployment_runs` row removes
 *      its child `deployment_run_logs` rows automatically (ON DELETE CASCADE).
 *      If the logs linger, the test fails and prints the migration to add the
 *      constraint.
 *
 * The Drizzle schema in `lib/db/src/schema/deployment-runs.ts` declares
 * `run_id` as `text("run_id").notNull()` but does NOT add `.references()`,
 * so no FK is emitted by the ORM migration.  Both tests will fail until the
 * constraint is added via:
 *
 *   ALTER TABLE deployment_run_logs
 *     ADD CONSTRAINT deployment_run_logs_run_id_fkey
 *     FOREIGN KEY (run_id) REFERENCES deployment_runs(id) ON DELETE CASCADE;
 *
 * Also add `.references(() => deploymentRuns.id, { onDelete: 'cascade' })` to
 * the `runId` column in `lib/db/src/schema/deployment-runs.ts` so future
 * Drizzle migrations keep the constraint in place.
 *
 * This test intentionally bypasses the ORM so it probes raw DB constraints
 * rather than application-layer safety nets.
 *
 * Behaviour
 * ─────────
 * • Skipped automatically when DATABASE_URL is not set (CI without a DB, unit
 *   test runs, etc.) so it never breaks environments that lack a live DB.
 * • Cleans up any partial test rows in an `afterAll` block so the tables are
 *   left in the same state they were found in.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";

const TEST_RUN_ID  = "__fk_constraint_test_run__";
const TEST_LOG_ID  = "__fk_constraint_test_log__";
const TEST_PROJ_ID = "__fk_constraint_test_project__";

const MIGRATION_HINT =
  "Apply this migration to add the constraint:\n\n" +
  "  ALTER TABLE deployment_run_logs\n" +
  "    ADD CONSTRAINT deployment_run_logs_run_id_fkey\n" +
  "    FOREIGN KEY (run_id) REFERENCES deployment_runs(id) ON DELETE CASCADE;\n\n" +
  "Also add .references(() => deploymentRuns.id, { onDelete: 'cascade' }) to the\n" +
  "runId column in lib/db/src/schema/deployment-runs.ts so future migrations keep it.";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns a connected pg.Client or null when DATABASE_URL is absent.
 * Callers must call client.end() themselves.
 */
async function connectOrNull(): Promise<pg.Client | null> {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

async function cleanup(client: pg.Client): Promise<void> {
  await client
    .query("DELETE FROM deployment_run_logs WHERE id = $1", [TEST_LOG_ID])
    .catch(() => {});
  await client
    .query("DELETE FROM deployment_runs WHERE id = $1", [TEST_RUN_ID])
    .catch(() => {});
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe(
  "deployment_run_logs — FK constraint on run_id (integration)",
  () => {
    let client: pg.Client | null = null;

    beforeAll(async () => {
      client = await connectOrNull();
    });

    afterAll(async () => {
      if (client) {
        await cleanup(client);
        await client.end();
      }
    });

    // ── Test 1: orphan-insert guard ─────────────────────────────────────────

    it(
      "rejects INSERT into deployment_run_logs when run_id does not exist in deployment_runs (error 23503)",
      async () => {
        if (!client) {
          console.log(
            "  ⚠  DATABASE_URL not set — skipping FK orphan-insert integration test",
          );
          return;
        }

        await cleanup(client);

        // Attempt a raw INSERT referencing a run_id that does not exist.
        let caughtError: unknown = null;
        try {
          await client.query(
            `INSERT INTO deployment_run_logs (id, run_id, step, level, message)
             VALUES ($1, $2, 'validate', 'info', 'orphan log test')`,
            [TEST_LOG_ID, TEST_RUN_ID],
          );
        } catch (err) {
          caughtError = err;
        }

        // Cleanup the orphan row if the INSERT somehow succeeded (no FK yet).
        if (!caughtError) {
          await client
            .query("DELETE FROM deployment_run_logs WHERE id = $1", [TEST_LOG_ID])
            .catch(() => {});
        }

        expect(
          caughtError,
          "Expected PostgreSQL to reject the INSERT with a foreign-key violation (23503) " +
            "but the INSERT succeeded — deployment_run_logs.run_id has no database-level FK.\n" +
            MIGRATION_HINT,
        ).not.toBeNull();

        const pgErr = caughtError as { code?: string };
        expect(pgErr.code).toBe("23503"); // foreign_key_violation
      },
    );

    // ── Test 2: cascade-delete guard ────────────────────────────────────────

    it(
      "removes deployment_run_logs rows automatically when the parent deployment_run is deleted (ON DELETE CASCADE)",
      async () => {
        if (!client) {
          console.log(
            "  ⚠  DATABASE_URL not set — skipping FK cascade-delete integration test",
          );
          return;
        }

        await cleanup(client);

        // Insert a parent run.
        await client.query(
          `INSERT INTO deployment_runs (id, project_id, status, triggered_at, updated_at)
           VALUES ($1, $2, 'queued', NOW(), NOW())`,
          [TEST_RUN_ID, TEST_PROJ_ID],
        );

        // Insert a child log row.
        await client.query(
          `INSERT INTO deployment_run_logs (id, run_id, step, level, message)
           VALUES ($1, $2, 'validate', 'info', 'cascade delete test')`,
          [TEST_LOG_ID, TEST_RUN_ID],
        );

        // Sanity: log row must exist before we delete the parent.
        const before = await client.query<{ id: string }>(
          "SELECT id FROM deployment_run_logs WHERE id = $1",
          [TEST_LOG_ID],
        );
        expect(before.rows).toHaveLength(1);

        // Delete the parent run.
        await client.query(
          "DELETE FROM deployment_runs WHERE id = $1",
          [TEST_RUN_ID],
        );

        // The log row must have been removed by the CASCADE rule.
        const after = await client.query<{ id: string }>(
          "SELECT id FROM deployment_run_logs WHERE id = $1",
          [TEST_LOG_ID],
        );

        expect(
          after.rows,
          "Expected deployment_run_logs row to be removed automatically when its parent " +
            "deployment_runs row was deleted (ON DELETE CASCADE), but the orphan row still " +
            "exists — no database-level FK with CASCADE is in place.\n" +
            MIGRATION_HINT,
        ).toHaveLength(0);
      },
    );

    // ── Test 3: valid insert + read sanity ──────────────────────────────────

    it(
      "accepts INSERT into deployment_run_logs when run_id exists in deployment_runs",
      async () => {
        if (!client) {
          console.log(
            "  ⚠  DATABASE_URL not set — skipping sanity-check integration test",
          );
          return;
        }

        await cleanup(client);

        // Insert a fresh parent run.
        await client.query(
          `INSERT INTO deployment_runs (id, project_id, status, triggered_at, updated_at)
           VALUES ($1, $2, 'queued', NOW(), NOW())`,
          [TEST_RUN_ID, TEST_PROJ_ID],
        );

        // A log row that references the real parent must succeed.
        await expect(
          client.query(
            `INSERT INTO deployment_run_logs (id, run_id, step, level, message)
             VALUES ($1, $2, 'validate', 'info', 'valid log entry')`,
            [TEST_LOG_ID, TEST_RUN_ID],
          ),
        ).resolves.not.toThrow();

        // Verify the row landed.
        const result = await client.query<{ id: string }>(
          "SELECT id FROM deployment_run_logs WHERE id = $1",
          [TEST_LOG_ID],
        );
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].id).toBe(TEST_LOG_ID);
      },
    );
  },
);
