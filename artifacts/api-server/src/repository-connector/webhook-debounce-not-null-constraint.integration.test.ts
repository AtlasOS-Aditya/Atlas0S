/**
 * webhook_debounce.triggered_at — NOT NULL constraint integration test
 *
 * Verifies that PostgreSQL itself rejects a raw INSERT that supplies NULL for
 * `triggered_at`, confirming the NOT NULL constraint set in the Drizzle schema
 * (`.notNull()`) is present in the live database column.
 *
 * This test intentionally bypasses the ORM and Drizzle defaults so it probes
 * the raw DB constraint rather than application-layer safety nets.  It is the
 * only guard that catches a mis-applied migration that drops the constraint
 * silently.
 *
 * Behaviour
 * ─────────
 * • Skipped automatically when DATABASE_URL is not set (CI without a DB, unit
 *   test runs, etc.) so it never breaks environments that lack a live DB.
 * • Cleans up any partial test rows in an `afterAll` block so the table is left
 *   in the same state it was found in.
 *
 * Expected PostgreSQL error
 * ─────────────────────────
 * Code 23502 — "not_null_violation"
 * Message contains the column name "triggered_at".
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";

const TEST_PROJECT_ID = "__not_null_constraint_test__";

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

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe(
  "webhook_debounce — NOT NULL constraint on triggered_at (integration)",
  () => {
    let client: pg.Client | null = null;

    beforeAll(async () => {
      client = await connectOrNull();
    });

    afterAll(async () => {
      if (client) {
        // Best-effort cleanup — remove any row left by a failed test run.
        await client
          .query(
            "DELETE FROM webhook_debounce WHERE project_id = $1",
            [TEST_PROJECT_ID],
          )
          .catch(() => {
            /* ignore — table may not exist in all environments */
          });
        await client.end();
      }
    });

    it(
      "rejects INSERT with triggered_at = NULL (PostgreSQL error 23502)",
      async () => {
        if (!client) {
          console.log(
            "  ⚠  DATABASE_URL not set — skipping NOT NULL constraint integration test",
          );
          return;
        }

        // Ensure no stale row from a previous run interferes.
        await client.query(
          "DELETE FROM webhook_debounce WHERE project_id = $1",
          [TEST_PROJECT_ID],
        );

        // Attempt a raw INSERT that explicitly supplies NULL for triggered_at.
        // We use a parameterised query to prevent any driver-level type coercion
        // from silently converting the null to a default value.
        let caughtError: unknown = null;
        try {
          await client.query(
            "INSERT INTO webhook_debounce (project_id, triggered_at) VALUES ($1, $2)",
            [TEST_PROJECT_ID, null],
          );
        } catch (err) {
          caughtError = err;
        }

        // The INSERT must have failed.
        expect(
          caughtError,
          "Expected PostgreSQL to throw a NOT NULL violation but the INSERT succeeded — " +
            "the triggered_at column may be missing its NOT NULL constraint in the live DB.",
        ).not.toBeNull();

        // The error must be the PostgreSQL NOT NULL violation code.
        const pgErr = caughtError as { code?: string; message?: string };
        expect(pgErr.code).toBe("23502"); // not_null_violation
        expect(pgErr.message?.toLowerCase()).toContain("triggered_at");
      },
    );

    it(
      "accepts INSERT with a valid triggered_at timestamp (sanity check)",
      async () => {
        if (!client) {
          console.log(
            "  ⚠  DATABASE_URL not set — skipping sanity-check integration test",
          );
          return;
        }

        // Ensure no stale row from the previous test's failed write interferes.
        await client.query(
          "DELETE FROM webhook_debounce WHERE project_id = $1",
          [TEST_PROJECT_ID],
        );

        // A well-formed INSERT must succeed so we confirm the test can actually
        // reach the DB (ruling out a firewall / permission issue that would make
        // every test a false negative).
        await expect(
          client.query(
            "INSERT INTO webhook_debounce (project_id, triggered_at) VALUES ($1, NOW())",
            [TEST_PROJECT_ID],
          ),
        ).resolves.not.toThrow();

        // Verify the row landed in the table.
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
