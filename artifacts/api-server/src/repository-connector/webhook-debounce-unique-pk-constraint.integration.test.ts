/**
 * webhook_debounce.project_id — PRIMARY KEY (unique) constraint integration test
 *
 * Verifies that PostgreSQL rejects a duplicate INSERT on `project_id`, confirming
 * the PRIMARY KEY constraint defined in the Drizzle schema (`.primaryKey()`) is
 * present in the live database column.
 *
 * This test intentionally bypasses the ORM so it probes the raw DB constraint
 * rather than the application-layer upsert logic.  It is the only guard that
 * catches a mis-applied migration that drops the PK or replaces it with a
 * non-unique index.
 *
 * Behaviour
 * ─────────
 * • Requires DATABASE_URL — the global setup (require-database-url.ts) exits
 *   the process before any test runs when DATABASE_URL is absent, so this suite
 *   never silently passes without a live DB.
 * • Cleans up test rows in an `afterAll` block so the table is left in the same
 *   state it was found in.
 *
 * Expected PostgreSQL error
 * ─────────────────────────
 * Code 23505 — "unique_violation"
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";

const TEST_PROJECT_ID = "__pk_unique_constraint_test__";

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe(
  "webhook_debounce — PRIMARY KEY (unique) constraint on project_id (integration)",
  () => {
    let client: pg.Client;

    beforeAll(async () => {
      // DATABASE_URL is guaranteed present by the global setup.
      client = new pg.Client({ connectionString: process.env.DATABASE_URL });
      await client.connect();
    });

    afterAll(async () => {
      await client
        .query("DELETE FROM webhook_debounce WHERE project_id = $1", [
          TEST_PROJECT_ID,
        ])
        .catch(() => {
          /* ignore — table may not exist in all environments */
        });
      await client.end();
    });

    it(
      "rejects a duplicate INSERT on project_id (PostgreSQL error 23505)",
      async () => {
        // Ensure no stale row from a previous run interferes.
        await client.query(
          "DELETE FROM webhook_debounce WHERE project_id = $1",
          [TEST_PROJECT_ID],
        );

        // Insert the first row — this must succeed.
        await client.query(
          "INSERT INTO webhook_debounce (project_id, triggered_at) VALUES ($1, NOW())",
          [TEST_PROJECT_ID],
        );

        // A second INSERT with the same project_id must violate the PK constraint.
        let caughtError: unknown = null;
        try {
          await client.query(
            "INSERT INTO webhook_debounce (project_id, triggered_at) VALUES ($1, NOW())",
            [TEST_PROJECT_ID],
          );
        } catch (err) {
          caughtError = err;
        }

        expect(
          caughtError,
          "Expected PostgreSQL to throw a unique-violation but the duplicate INSERT succeeded — " +
            "the project_id PRIMARY KEY constraint may be missing in the live DB.",
        ).not.toBeNull();

        const pgErr = caughtError as { code?: string; message?: string };
        expect(pgErr.code).toBe("23505"); // unique_violation
      },
    );

    it(
      "accepts an UPSERT (ON CONFLICT DO UPDATE) on project_id (sanity check)",
      async () => {
        // The normal application path is an upsert — confirm it still works.
        await expect(
          client.query(
            `INSERT INTO webhook_debounce (project_id, triggered_at) VALUES ($1, NOW())
             ON CONFLICT (project_id) DO UPDATE SET triggered_at = NOW()`,
            [TEST_PROJECT_ID],
          ),
        ).resolves.not.toThrow();

        const result = await client.query<{ project_id: string }>(
          "SELECT project_id FROM webhook_debounce WHERE project_id = $1",
          [TEST_PROJECT_ID],
        );
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].project_id).toBe(TEST_PROJECT_ID);
      },
    );
  },
);
