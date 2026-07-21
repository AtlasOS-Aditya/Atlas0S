/**
 * repositories — last_known_sha & webhook_secret column integration test
 *
 * Verifies that the `last_known_sha` and `webhook_secret` columns exist in the
 * live `repositories` table and survive a full write→read round-trip with
 * non-NULL values.
 *
 * Why a round-trip, not just a NULL test?
 * ────────────────────────────────────────
 * Both columns are nullable by design (migrations can legitimately leave them
 * NULL), so testing for a NOT NULL violation would always pass even after a
 * column is dropped — the DB would simply reject the INSERT for a different
 * reason (unknown column).  Instead we write a known sentinel value and read
 * it back; if either column is missing the SELECT returns no matching rows and
 * the assertion fails.
 *
 * This is the only guard that catches a mis-applied migration that silently
 * drops or renames `last_known_sha` or `webhook_secret` before it ships.
 *
 * Behaviour
 * ─────────
 * • Requires DATABASE_URL — the global setup (require-database-url.ts) exits
 *   the process before any test runs when DATABASE_URL is absent, so this
 *   suite never silently passes without a live DB.
 * • Cleans up all test rows in `afterAll`.
 *
 * Columns under test
 * ──────────────────
 * • last_known_sha  — stores the HEAD commit SHA recorded by the backward-SHA
 *                     guard and the poller sync path.
 * • webhook_secret  — stores the HMAC-SHA256 signing secret used to verify
 *                     GitHub webhook deliveries.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { randomUUID } from "node:crypto";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimum required columns for a valid repositories INSERT. */
function buildInsertSql(): string {
  return `
    INSERT INTO repositories
      (id, project_id, source, status, connected_at, updated_at)
    VALUES
      ($1, $2, 'github', 'connected', NOW(), NOW())
  `;
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe(
  "repositories — last_known_sha & webhook_secret column round-trip (integration)",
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
          .query(`DELETE FROM repositories WHERE id = ANY($1::text[])`, [
            testIds,
          ])
          .catch(() => {
            /* ignore — table may not exist in all environments */
          });
      }
      await client.end();
    });

    // ── last_known_sha ───────────────────────────────────────────────────────

    it(
      "accepts a write and returns the correct value for last_known_sha",
      async () => {
        const id = randomUUID();
        const projectId = `__col_constraint_test_sha_${id}`;
        testIds.push(id);

        const sentinelSha =
          "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";

        // Insert without last_known_sha so we can confirm UPDATE is also round-trippable.
        await client.query(buildInsertSql(), [id, projectId]);

        // Set last_known_sha via UPDATE (mirrors how the app writes it via advanceSyncInfo).
        await client.query(
          `UPDATE repositories SET last_known_sha = $1 WHERE id = $2`,
          [sentinelSha, id],
        );

        // Read it back.
        const result = await client.query<{ last_known_sha: string | null }>(
          `SELECT last_known_sha FROM repositories WHERE id = $1`,
          [id],
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].last_known_sha).toBe(sentinelSha);
      },
    );

    it(
      "round-trips last_known_sha when written at INSERT time",
      async () => {
        const id = randomUUID();
        const projectId = `__col_constraint_test_sha2_${id}`;
        testIds.push(id);

        const sentinelSha =
          "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef";

        await client.query(
          `INSERT INTO repositories
             (id, project_id, source, status, last_known_sha, connected_at, updated_at)
           VALUES
             ($1, $2, 'github', 'connected', $3, NOW(), NOW())`,
          [id, projectId, sentinelSha],
        );

        const result = await client.query<{ last_known_sha: string | null }>(
          `SELECT last_known_sha FROM repositories WHERE id = $1`,
          [id],
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].last_known_sha).toBe(sentinelSha);
      },
    );

    // ── webhook_secret ───────────────────────────────────────────────────────

    it(
      "accepts a write and returns the correct value for webhook_secret",
      async () => {
        const id = randomUUID();
        const projectId = `__col_constraint_test_secret_${id}`;
        testIds.push(id);

        const sentinelSecret = "whsec_test_sentinel_value_for_column_guard";

        // Insert a base row, then write the secret via UPDATE (mirrors the
        // updateWebhookSecretForRepo path in the repository repository).
        await client.query(buildInsertSql(), [id, projectId]);

        await client.query(
          `UPDATE repositories SET webhook_secret = $1 WHERE id = $2`,
          [sentinelSecret, id],
        );

        const result = await client.query<{ webhook_secret: string | null }>(
          `SELECT webhook_secret FROM repositories WHERE id = $1`,
          [id],
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].webhook_secret).toBe(sentinelSecret);
      },
    );

    it(
      "round-trips webhook_secret when written at INSERT time",
      async () => {
        const id = randomUUID();
        const projectId = `__col_constraint_test_secret2_${id}`;
        testIds.push(id);

        const sentinelSecret = "whsec_another_sentinel_for_insert_roundtrip";

        await client.query(
          `INSERT INTO repositories
             (id, project_id, source, status, webhook_secret, connected_at, updated_at)
           VALUES
             ($1, $2, 'github', 'connected', $3, NOW(), NOW())`,
          [id, projectId, sentinelSecret],
        );

        const result = await client.query<{ webhook_secret: string | null }>(
          `SELECT webhook_secret FROM repositories WHERE id = $1`,
          [id],
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].webhook_secret).toBe(sentinelSecret);
      },
    );

    // ── combined round-trip ──────────────────────────────────────────────────

    it(
      "round-trips both last_known_sha and webhook_secret in a single row",
      async () => {
        const id = randomUUID();
        const projectId = `__col_constraint_test_both_${id}`;
        testIds.push(id);

        const sentinelSha = "cafebabecafebabecafebabecafebabecafebabe";
        const sentinelSecret = "whsec_combined_roundtrip_sentinel";

        await client.query(
          `INSERT INTO repositories
             (id, project_id, source, status,
              last_known_sha, webhook_secret,
              connected_at, updated_at)
           VALUES
             ($1, $2, 'github', 'connected', $3, $4, NOW(), NOW())`,
          [id, projectId, sentinelSha, sentinelSecret],
        );

        const result = await client.query<{
          last_known_sha: string | null;
          webhook_secret: string | null;
        }>(
          `SELECT last_known_sha, webhook_secret FROM repositories WHERE id = $1`,
          [id],
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].last_known_sha).toBe(sentinelSha);
        expect(result.rows[0].webhook_secret).toBe(sentinelSecret);
      },
    );

    // ── overwrite (SHA advance) ──────────────────────────────────────────────

    it(
      "correctly overwrites last_known_sha when advanced to a newer value",
      async () => {
        const id = randomUUID();
        const projectId = `__col_constraint_test_advance_${id}`;
        testIds.push(id);

        const firstSha = "1111111111111111111111111111111111111111";
        const secondSha = "2222222222222222222222222222222222222222";

        await client.query(
          `INSERT INTO repositories
             (id, project_id, source, status, last_known_sha, connected_at, updated_at)
           VALUES
             ($1, $2, 'github', 'connected', $3, NOW(), NOW())`,
          [id, projectId, firstSha],
        );

        // Advance to a newer SHA (simulates advanceSyncInfo succeeding).
        await client.query(
          `UPDATE repositories
              SET last_known_sha = $1, updated_at = NOW()
            WHERE id = $2`,
          [secondSha, id],
        );

        const result = await client.query<{ last_known_sha: string | null }>(
          `SELECT last_known_sha FROM repositories WHERE id = $1`,
          [id],
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].last_known_sha).toBe(secondSha);
      },
    );
  },
);
