/**
 * projects — NOT NULL constraint integration test
 *
 * Verifies that PostgreSQL rejects a raw INSERT that supplies NULL for `name`,
 * the only user-supplied NOT NULL column in the `projects` table (all others
 * have server-side defaults and so never reach the DB as NULL).
 *
 * This test intentionally bypasses the ORM and Zod validation layer so it
 * probes the raw DB constraint.  It is the only guard that catches a
 * mis-applied migration that silently drops the NOT NULL constraint.
 *
 * Behaviour
 * ─────────
 * • Requires DATABASE_URL — the global setup (require-database-url.ts) exits
 *   the process before any test runs when DATABASE_URL is absent, so this suite
 *   never silently passes without a live DB.
 * • Cleans up any test rows in `afterAll`.
 *
 * Expected PostgreSQL error
 * ─────────────────────────
 * Code 23502 — "not_null_violation"
 * Message contains the column name "name".
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { randomUUID } from "node:crypto";

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe("projects — NOT NULL constraint on name (integration)", () => {
  let client: pg.Client;
  const testIds: string[] = [];

  beforeAll(async () => {
    // DATABASE_URL is guaranteed present by the global setup.
    client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
  });

  afterAll(async () => {
    if (testIds.length > 0) {
      await client
        .query(`DELETE FROM projects WHERE id = ANY($1::text[])`, [testIds])
        .catch(() => {/* ignore */});
    }
    await client.end();
  });

  it(
    "rejects INSERT with name = NULL (PostgreSQL error 23502)",
    async () => {
      const id = randomUUID();
      testIds.push(id);

      let caughtError: unknown = null;
      try {
        await client.query(
          "INSERT INTO projects (id, name) VALUES ($1, $2)",
          [id, null],
        );
      } catch (err) {
        caughtError = err;
      }

      expect(
        caughtError,
        "Expected PostgreSQL to throw a NOT NULL violation for projects.name but the INSERT succeeded — " +
          "the name column may be missing its NOT NULL constraint in the live DB.",
      ).not.toBeNull();

      const pgErr = caughtError as { code?: string; message?: string };
      expect(pgErr.code).toBe("23502"); // not_null_violation
      expect(pgErr.message?.toLowerCase()).toContain("name");
    },
  );

  it(
    "accepts INSERT with a valid name (sanity check)",
    async () => {
      const id = randomUUID();
      testIds.push(id);

      await expect(
        client.query(
          "INSERT INTO projects (id, name) VALUES ($1, $2)",
          [id, "__constraint_test_project__"],
        ),
      ).resolves.not.toThrow();

      const result = await client.query<{ id: string }>(
        "SELECT id FROM projects WHERE id = $1",
        [id],
      );
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].id).toBe(id);
    },
  );
});
