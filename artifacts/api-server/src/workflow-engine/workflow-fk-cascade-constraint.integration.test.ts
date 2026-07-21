/**
 * workflow_step_runs / workflow_history — FK cascade constraint integration tests
 *
 * Verifies two constraints defined in the Drizzle workflow schema:
 *
 * 1. workflow_step_runs.run_id references workflow_runs.id
 *    — INSERT with a non-existent run_id must be rejected (error 23503).
 *    — ON DELETE CASCADE: deleting the parent workflow_run must also remove
 *      its child step_runs (confirmed by a SELECT after deletion).
 *
 * 2. workflow_history.run_id references workflow_runs.id
 *    — Same FK rejection and cascade behaviour.
 *
 * Both FK relationships depend on workflow_runs.definition_id → workflow_definitions.id
 * (also ON DELETE CASCADE), so the test scaffolds a minimal definition + run first.
 *
 * This test intentionally bypasses the ORM so it probes raw DB constraints.
 * It is the only guard that catches a mis-applied migration that drops a
 * FOREIGN KEY or its CASCADE rule.
 *
 * Behaviour
 * ─────────
 * • Requires DATABASE_URL — the global setup (require-database-url.ts) exits
 *   the process before any test runs when DATABASE_URL is absent, so this suite
 *   never silently passes without a live DB.
 * • Cleans up all scaffolded rows in `afterAll` (cascade ensures children go too).
 *
 * Expected PostgreSQL errors
 * ──────────────────────────
 * Code 23503 — "foreign_key_violation"  (insert with bad FK)
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { randomUUID } from "node:crypto";

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe(
  "workflow FK + CASCADE constraints (integration)",
  () => {
    let client: pg.Client;

    // IDs for the scaffolded parent rows that drive child-table tests.
    let definitionId: string;
    let runId: string;

    beforeAll(async () => {
      // DATABASE_URL is guaranteed present by the global setup.
      client = new pg.Client({ connectionString: process.env.DATABASE_URL });
      await client.connect();

      definitionId = randomUUID();
      runId = randomUUID();

      // Scaffold a minimal workflow_definition row.
      await client.query(
        `INSERT INTO workflow_definitions (id, name, type)
         VALUES ($1, '__fk_test_definition__', 'test')`,
        [definitionId],
      );

      // Scaffold a minimal workflow_run that references the definition.
      await client.query(
        `INSERT INTO workflow_runs (id, definition_id, status)
         VALUES ($1, $2, 'pending')`,
        [runId, definitionId],
      );
    });

    afterAll(async () => {
      // Deleting the definition cascades to runs → step_runs + history.
      await client
        .query("DELETE FROM workflow_definitions WHERE id = $1", [
          definitionId,
        ])
        .catch(() => {/* ignore */});
      await client.end();
    });

    // ── workflow_step_runs FK rejection ────────────────────────────────────

    it(
      "rejects INSERT into workflow_step_runs with a non-existent run_id (PostgreSQL error 23503)",
      async () => {
        const bogusRunId = "__nonexistent_run__";
        let caughtError: unknown = null;
        try {
          await client.query(
            `INSERT INTO workflow_step_runs
               (id, run_id, step_id, step_name, step_index, step_type, status)
             VALUES ($1, $2, 'step-1', 'Init', 0, 'action', 'pending')`,
            [randomUUID(), bogusRunId],
          );
        } catch (err) {
          caughtError = err;
        }

        expect(
          caughtError,
          "Expected PostgreSQL to reject an orphaned workflow_step_runs row but the INSERT succeeded — " +
            "the run_id FOREIGN KEY may be missing in the live DB.",
        ).not.toBeNull();

        const pgErr = caughtError as { code?: string; message?: string };
        expect(pgErr.code).toBe("23503"); // foreign_key_violation
      },
    );

    // ── workflow_step_runs CASCADE ─────────────────────────────────────────

    it(
      "cascades deletion of workflow_step_runs when the parent workflow_run is deleted",
      async () => {
        // Create a dedicated run for this sub-test so we can delete it cleanly.
        const cascadeRunId = randomUUID();
        await client.query(
          `INSERT INTO workflow_runs (id, definition_id, status) VALUES ($1, $2, 'pending')`,
          [cascadeRunId, definitionId],
        );

        const stepId = randomUUID();
        await client.query(
          `INSERT INTO workflow_step_runs
             (id, run_id, step_id, step_name, step_index, step_type, status)
           VALUES ($1, $2, 'step-1', 'Init', 0, 'action', 'pending')`,
          [stepId, cascadeRunId],
        );

        // Confirm the step row was inserted.
        const before = await client.query<{ id: string }>(
          "SELECT id FROM workflow_step_runs WHERE id = $1",
          [stepId],
        );
        expect(before.rows).toHaveLength(1);

        // Delete the parent run.
        await client.query("DELETE FROM workflow_runs WHERE id = $1", [
          cascadeRunId,
        ]);

        // The step row must have been removed by the CASCADE rule.
        const after = await client.query<{ id: string }>(
          "SELECT id FROM workflow_step_runs WHERE id = $1",
          [stepId],
        );
        expect(
          after.rows,
          "workflow_step_runs row was not removed when parent workflow_run was deleted — " +
            "the ON DELETE CASCADE rule may be missing in the live DB.",
        ).toHaveLength(0);
      },
    );

    // ── workflow_history FK rejection ──────────────────────────────────────

    it(
      "rejects INSERT into workflow_history with a non-existent run_id (PostgreSQL error 23503)",
      async () => {
        const bogusRunId = "__nonexistent_run__";
        let caughtError: unknown = null;
        try {
          await client.query(
            `INSERT INTO workflow_history (id, run_id, event_type)
             VALUES ($1, $2, 'started')`,
            [randomUUID(), bogusRunId],
          );
        } catch (err) {
          caughtError = err;
        }

        expect(
          caughtError,
          "Expected PostgreSQL to reject an orphaned workflow_history row but the INSERT succeeded — " +
            "the run_id FOREIGN KEY may be missing in the live DB.",
        ).not.toBeNull();

        const pgErr = caughtError as { code?: string; message?: string };
        expect(pgErr.code).toBe("23503"); // foreign_key_violation
      },
    );

    // ── workflow_history CASCADE ───────────────────────────────────────────

    it(
      "cascades deletion of workflow_history when the parent workflow_run is deleted",
      async () => {
        const cascadeRunId = randomUUID();
        await client.query(
          `INSERT INTO workflow_runs (id, definition_id, status) VALUES ($1, $2, 'pending')`,
          [cascadeRunId, definitionId],
        );

        const histId = randomUUID();
        await client.query(
          `INSERT INTO workflow_history (id, run_id, event_type) VALUES ($1, $2, 'started')`,
          [histId, cascadeRunId],
        );

        const before = await client.query<{ id: string }>(
          "SELECT id FROM workflow_history WHERE id = $1",
          [histId],
        );
        expect(before.rows).toHaveLength(1);

        await client.query("DELETE FROM workflow_runs WHERE id = $1", [
          cascadeRunId,
        ]);

        const after = await client.query<{ id: string }>(
          "SELECT id FROM workflow_history WHERE id = $1",
          [histId],
        );
        expect(
          after.rows,
          "workflow_history row was not removed when parent workflow_run was deleted — " +
            "the ON DELETE CASCADE rule may be missing in the live DB.",
        ).toHaveLength(0);
      },
    );

    // ── sanity check ────────────────────────────────────────────────────────

    it(
      "accepts valid workflow_step_runs and workflow_history INSERTs under a real run (sanity check)",
      async () => {
        const stepId = randomUUID();
        const histId = randomUUID();

        await expect(
          client.query(
            `INSERT INTO workflow_step_runs
               (id, run_id, step_id, step_name, step_index, step_type, status)
             VALUES ($1, $2, 'step-sanity', 'Sanity', 0, 'action', 'pending')`,
            [stepId, runId],
          ),
        ).resolves.not.toThrow();

        await expect(
          client.query(
            `INSERT INTO workflow_history (id, run_id, event_type) VALUES ($1, $2, 'started')`,
            [histId, runId],
          ),
        ).resolves.not.toThrow();
      },
    );
  },
);
