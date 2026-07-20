/**
 * credentials — NOT NULL constraint integration tests
 *
 * Verifies that PostgreSQL rejects raw INSERTs that supply NULL for columns
 * declared `.notNull()` in the Drizzle schema:
 *   • name
 *   • encrypted_value
 *
 * The `provider` and `status` columns use PostgreSQL enum types — a NULL there
 * typically raises a different error class (22P02 / invalid_text_representation)
 * rather than 23502, so those are not included here.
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
 * • Cleans up test rows in `afterAll`.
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

describe("credentials — NOT NULL constraints (integration)", () => {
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
        .query(`DELETE FROM credentials WHERE id = ANY($1::text[])`, [testIds])
        .catch(() => {/* ignore */});
    }
    await client.end();
  });

  // ── name ────────────────────────────────────────────────────────────────────

  it(
    "rejects INSERT with name = NULL (PostgreSQL error 23502)",
    async () => {
      const id = randomUUID();
      testIds.push(id);

      let caughtError: unknown = null;
      try {
        await client.query(
          `INSERT INTO credentials (id, name, provider, encrypted_value)
           VALUES ($1, $2, 'github', 'enc-value')`,
          [id, null],
        );
      } catch (err) {
        caughtError = err;
      }

      expect(
        caughtError,
        "Expected PostgreSQL to reject NULL credentials.name but the INSERT succeeded.",
      ).not.toBeNull();

      const pgErr = caughtError as { code?: string; message?: string };
      expect(pgErr.code).toBe("23502"); // not_null_violation
      expect(pgErr.message?.toLowerCase()).toContain("name");
    },
  );

  // ── encrypted_value ─────────────────────────────────────────────────────────

  it(
    "rejects INSERT with encrypted_value = NULL (PostgreSQL error 23502)",
    async () => {
      const id = randomUUID();
      testIds.push(id);

      let caughtError: unknown = null;
      try {
        await client.query(
          `INSERT INTO credentials (id, name, provider, encrypted_value)
           VALUES ($1, 'test-cred', 'github', $2)`,
          [id, null],
        );
      } catch (err) {
        caughtError = err;
      }

      expect(
        caughtError,
        "Expected PostgreSQL to reject NULL credentials.encrypted_value but the INSERT succeeded.",
      ).not.toBeNull();

      const pgErr = caughtError as { code?: string; message?: string };
      expect(pgErr.code).toBe("23502"); // not_null_violation
      expect(pgErr.message?.toLowerCase()).toContain("encrypted_value");
    },
  );

  // ── sanity check ────────────────────────────────────────────────────────────

  it(
    "accepts a well-formed INSERT with all required columns present (sanity check)",
    async () => {
      const id = randomUUID();
      testIds.push(id);

      await expect(
        client.query(
          `INSERT INTO credentials (id, name, provider, encrypted_value)
           VALUES ($1, 'test-credential', 'github', 'encrypted-placeholder')`,
          [id],
        ),
      ).resolves.not.toThrow();

      const result = await client.query<{ id: string }>(
        "SELECT id FROM credentials WHERE id = $1",
        [id],
      );
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].id).toBe(id);
    },
  );
});
