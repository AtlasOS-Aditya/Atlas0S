/**
 * webhook_deliveries — NOT NULL constraint integration tests
 *
 * Verifies that PostgreSQL rejects raw INSERTs that supply NULL for columns
 * declared `.notNull()` in the Drizzle schema:
 *   • repo_full_name
 *   • status
 *   • reason
 *
 * This test intentionally bypasses the ORM and application-layer validation so
 * it probes raw DB constraints.  It is the only guard that catches a
 * mis-applied migration that silently drops a NOT NULL constraint.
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
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { randomUUID } from "node:crypto";

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe(
  "webhook_deliveries — NOT NULL constraints (integration)",
  () => {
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
          .query(
            `DELETE FROM webhook_deliveries WHERE id = ANY($1::text[])`,
            [testIds],
          )
          .catch(() => {/* ignore */});
      }
      await client.end();
    });

    // ── repo_full_name ──────────────────────────────────────────────────────

    it(
      "rejects INSERT with repo_full_name = NULL (PostgreSQL error 23502)",
      async () => {
        const id = randomUUID();
        testIds.push(id);

        let caughtError: unknown = null;
        try {
          await client.query(
            `INSERT INTO webhook_deliveries (id, repo_full_name, status, reason)
             VALUES ($1, $2, 'accepted', 'ok')`,
            [id, null],
          );
        } catch (err) {
          caughtError = err;
        }

        expect(
          caughtError,
          "Expected PostgreSQL to reject NULL repo_full_name but the INSERT succeeded.",
        ).not.toBeNull();

        const pgErr = caughtError as { code?: string; message?: string };
        expect(pgErr.code).toBe("23502"); // not_null_violation
        expect(pgErr.message?.toLowerCase()).toContain("repo_full_name");
      },
    );

    // ── status ──────────────────────────────────────────────────────────────

    it(
      "rejects INSERT with status = NULL (PostgreSQL error 23502)",
      async () => {
        const id = randomUUID();
        testIds.push(id);

        let caughtError: unknown = null;
        try {
          await client.query(
            `INSERT INTO webhook_deliveries (id, repo_full_name, status, reason)
             VALUES ($1, 'acme/api', $2, 'ok')`,
            [id, null],
          );
        } catch (err) {
          caughtError = err;
        }

        expect(
          caughtError,
          "Expected PostgreSQL to reject NULL status but the INSERT succeeded.",
        ).not.toBeNull();

        const pgErr = caughtError as { code?: string; message?: string };
        expect(pgErr.code).toBe("23502"); // not_null_violation
        expect(pgErr.message?.toLowerCase()).toContain("status");
      },
    );

    // ── reason ───────────────────────────────────────────────────────────────

    it(
      "rejects INSERT with reason = NULL (PostgreSQL error 23502)",
      async () => {
        const id = randomUUID();
        testIds.push(id);

        let caughtError: unknown = null;
        try {
          await client.query(
            `INSERT INTO webhook_deliveries (id, repo_full_name, status, reason)
             VALUES ($1, 'acme/api', 'accepted', $2)`,
            [id, null],
          );
        } catch (err) {
          caughtError = err;
        }

        expect(
          caughtError,
          "Expected PostgreSQL to reject NULL reason but the INSERT succeeded.",
        ).not.toBeNull();

        const pgErr = caughtError as { code?: string; message?: string };
        expect(pgErr.code).toBe("23502"); // not_null_violation
        expect(pgErr.message?.toLowerCase()).toContain("reason");
      },
    );

    // ── sanity check ────────────────────────────────────────────────────────

    it(
      "accepts a well-formed INSERT with all required columns present (sanity check)",
      async () => {
        const id = randomUUID();
        testIds.push(id);

        await expect(
          client.query(
            `INSERT INTO webhook_deliveries (id, repo_full_name, status, reason, received_at)
             VALUES ($1, 'acme/api', 'accepted', 'signature verified', NOW())`,
            [id],
          ),
        ).resolves.not.toThrow();

        const result = await client.query<{ id: string }>(
          "SELECT id FROM webhook_deliveries WHERE id = $1",
          [id],
        );
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].id).toBe(id);
      },
    );
  },
);
