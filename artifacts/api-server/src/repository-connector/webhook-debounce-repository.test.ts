/**
 * WebhookDebounceRepository — unit tests for timestamp expiry logic
 *
 * These tests exercise the REAL isDebounced() / markTriggered() implementation
 * (not a mock) so the timestamp arithmetic is verified end-to-end.
 *
 * The PostgreSQL client (@workspace/db) is replaced with a lightweight
 * in-memory store so no real DB connection is required.  Vitest fake-timers
 * control Date.now() and new Date() so we can advance the clock past the
 * debounce window without sleeping.
 *
 * Tests
 * ─────
 *  1. isDebounced returns false when no row exists yet
 *  2. isDebounced returns true immediately after markTriggered
 *  3. isDebounced returns false once the clock advances past windowMs
 *  4. markTriggered on an existing row refreshes the timestamp (upsert)
 *  5. isDebounced returns false on a DB read error (fail-open)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ─── In-memory DB store ───────────────────────────────────────────────────────
//
// Shared state for the mocked drizzle db.  Each test gets a fresh store via
// beforeEach so rows never bleed across tests.

type DebounceRow = { triggeredAt: Date | null };
const store = new Map<string, DebounceRow>();

// ─── Hoisted mocks ────────────────────────────────────────────────────────────
//
// vi.mock() factories are hoisted above imports, so we hoist the store
// reference and builder functions here so they are available in the factory.

vi.mock("@workspace/db", () => {
  /**
   * Builds a chainable drizzle-like query object for SELECT.
   * The in-memory store is captured via closure; each test clears it in
   * beforeEach so it always reflects the current test's state.
   */
  const buildSelectChain = (columns: Record<string, unknown>) => ({
    from: (_table: unknown) => ({
      where: (_condition: unknown) => {
        // The condition is opaque to us — we key on the captured projectId.
        // We use a trick: the where() call receives the result of eq(), which
        // we intercept via a shared variable set by our eq() mock below.
        return Promise.resolve(
          currentWhereProjectId !== null && store.has(currentWhereProjectId)
            ? [{ triggeredAt: store.get(currentWhereProjectId)!.triggeredAt }]
            : [],
        );
      },
    }),
  });

  const buildInsertChain = (
    _table: unknown,
    values: { projectId: string; triggeredAt: Date },
  ) => ({
    onConflictDoUpdate: (_opts: unknown) => {
      store.set(values.projectId, { triggeredAt: values.triggeredAt });
      return Promise.resolve();
    },
  });

  /**
   * Builds a chainable drizzle-like DELETE object.
   *
   * Supports two call shapes:
   *   db.delete(table).where(condition).returning(columns)  — filtered delete
   *   db.delete(table).returning(columns)                   — delete all
   *
   * The condition is opaque; the mock relies on `currentNotInIds` set by the
   * notInArray() mock to know which keys to preserve.
   */
  const buildDeleteChain = (_table: unknown) => {
    const doDelete = (filterOut: boolean) => {
      const keysToDelete = filterOut && currentNotInIds !== null
        ? [...store.keys()].filter((k) => !currentNotInIds!.includes(k))
        : [...store.keys()];
      const result = keysToDelete.map((k) => ({ projectId: k }));
      keysToDelete.forEach((k) => store.delete(k));
      currentNotInIds = null;
      return Promise.resolve(result);
    };

    return {
      // .where(...).returning(...)
      where: (_condition: unknown) => ({
        returning: (_columns: unknown) => doDelete(true),
      }),
      // .returning(...) — no where clause → delete everything
      returning: (_columns: unknown) => doDelete(false),
    };
  };

  return {
    db: {
      select: (columns: Record<string, unknown>) => buildSelectChain(columns),
      insert: (table: unknown) => ({
        values: (vals: { projectId: string; triggeredAt: Date }) =>
          buildInsertChain(table, vals),
      }),
      delete: (table: unknown) => buildDeleteChain(table),
    },
  };
});

// Track the projectId captured from the most recent eq() call so our
// where() mock above can look it up in the store.
let currentWhereProjectId: string | null = null;

// Track the IDs captured from the most recent notInArray() call so our
// delete mock can filter which rows to remove.
let currentNotInIds: string[] | null = null;

vi.mock("drizzle-orm", () => ({
  eq: (_column: unknown, value: string) => {
    currentWhereProjectId = value;
    // Return a sentinel object — our mock db.where() ignores it.
    return { __eq: value };
  },
  notInArray: (_column: unknown, values: string[]) => {
    currentNotInIds = values;
    return { __notInArray: values };
  },
}));

vi.mock("@workspace/db/schema", () => ({
  webhookDebounce: {
    projectId: "projectId",
    triggeredAt: "triggeredAt",
  },
}));

vi.mock("../lib/logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

// ─── Import subject under test AFTER mocks are set up ────────────────────────

import { WebhookDebounceRepository } from "./webhook-debounce-repository";

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("WebhookDebounceRepository — timestamp expiry", () => {
  let repo: WebhookDebounceRepository;

  const WINDOW_MS = 5_000; // 5 second debounce window

  beforeEach(() => {
    // Fresh instance + empty store + real (non-fake) timers for each test
    repo = new (WebhookDebounceRepository as any)();
    store.clear();
    currentWhereProjectId = null;
    currentNotInIds = null;
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── 1. No row yet ────────────────────────────────────────────────────────────

  it("returns false when no row exists for the project", async () => {
    const result = await repo.isDebounced("proj-new", WINDOW_MS);
    expect(result).toBe(false);
  });

  // ── 2. Immediately after markTriggered ───────────────────────────────────────

  it("returns true immediately after markTriggered (within window)", async () => {
    vi.useFakeTimers();

    // t = 0
    await repo.markTriggered("proj-a");

    // Still at t = 0 — well within the 5 s window
    const debounced = await repo.isDebounced("proj-a", WINDOW_MS);
    expect(debounced).toBe(true);
  });

  // ── 3. Clock advances past the window ────────────────────────────────────────

  it("returns false once the clock advances past windowMs", async () => {
    vi.useFakeTimers();

    // t = 0 — trigger recorded
    await repo.markTriggered("proj-b");

    // Still inside the window → true
    const withinWindow = await repo.isDebounced("proj-b", WINDOW_MS);
    expect(withinWindow).toBe(true);

    // Advance clock by exactly windowMs + 1 ms → elapsed > windowMs → false
    vi.advanceTimersByTime(WINDOW_MS + 1);

    const afterWindow = await repo.isDebounced("proj-b", WINDOW_MS);
    expect(afterWindow).toBe(false);
  });

  // ── 4. markTriggered refreshes the timestamp (upsert behaviour) ──────────────

  it("refreshes the timestamp when markTriggered is called again before expiry", async () => {
    vi.useFakeTimers();

    // t = 0 — first trigger
    await repo.markTriggered("proj-c");

    // Advance to t = WINDOW_MS - 1 ms (still inside window)
    vi.advanceTimersByTime(WINDOW_MS - 1);

    // Second trigger — refreshes the timestamp to t = WINDOW_MS - 1
    await repo.markTriggered("proj-c");

    // Advance another WINDOW_MS - 1 ms; elapsed since second trigger is
    // (WINDOW_MS - 1) ms, which is still ≤ WINDOW_MS → should be true
    vi.advanceTimersByTime(WINDOW_MS - 1);

    const stillDebounced = await repo.isDebounced("proj-c", WINDOW_MS);
    expect(stillDebounced).toBe(true);

    // Advance 2 more ms → elapsed since second trigger = WINDOW_MS + 1 → false
    vi.advanceTimersByTime(2);

    const nowExpired = await repo.isDebounced("proj-c", WINDOW_MS);
    expect(nowExpired).toBe(false);
  });

  // ── 5. Off-by-one: elapsed exactly equal to windowMs ─────────────────────────

  it("still considers elapsed === windowMs as debounced (boundary: elapsed <= windowMs)", async () => {
    vi.useFakeTimers();

    // t = 0
    await repo.markTriggered("proj-d");

    // Advance exactly WINDOW_MS — elapsed === windowMs
    vi.advanceTimersByTime(WINDOW_MS);

    // The condition is `elapsed <= windowMs` so the boundary is inclusive
    const atBoundary = await repo.isDebounced("proj-d", WINDOW_MS);
    expect(atBoundary).toBe(true);

    // Advance 1 more ms → elapsed = WINDOW_MS + 1 → false
    vi.advanceTimersByTime(1);

    const pastBoundary = await repo.isDebounced("proj-d", WINDOW_MS);
    expect(pastBoundary).toBe(false);
  });

  // ── 6. NULL triggeredAt in DB row — fail-open without throwing ───────────────
  //
  // A schema migration gap, partial write, or manual DB edit can leave a row
  // where triggeredAt IS NULL.  isDebounced() must not call .getTime() on null
  // and must return false (fail-open) rather than throwing a TypeError.

  it("returns false (fail-open) when the DB row has a NULL triggeredAt", async () => {
    // Inject a row with a NULL timestamp directly into the in-memory store.
    // The mock db.select() will return this row to isDebounced().
    store.set("proj-null-ts", { triggeredAt: null });

    // Must return false — not throw — despite the NULL timestamp.
    const result = await repo.isDebounced("proj-null-ts", WINDOW_MS);
    expect(result).toBe(false);
  });

  // ── 7. Fail-open: DB read error allows the trigger ───────────────────────────

  it("returns false (fail-open) when the DB select throws", async () => {
    // Override the select mock temporarily to throw
    const { db } = await import("@workspace/db");
    const originalSelect = db.select;
    (db as any).select = () => {
      throw new Error("DB connection refused");
    };

    try {
      const result = await repo.isDebounced("proj-e", WINDOW_MS);
      expect(result).toBe(false);
    } finally {
      (db as any).select = originalSelect;
    }
  });
});

// ─── Multi-instance concurrency tests ────────────────────────────────────────
//
// These tests simulate two separate API-server instances (repoA, repoB) that
// share the same in-memory store (standing in for a shared PostgreSQL table).
// The shared `store` Map already provides this: any row written by repoA is
// immediately visible to repoB on its next read, exactly as a shared DB would
// behave.
//
// Three scenarios are covered:
//  7. Second instance sees the debounce window set by the first (cross-instance
//     visibility via shared state).
//  8. UPSERT idempotency: concurrent markTriggered calls from two instances
//     leave one consistent row and no errors.
//  9. Race condition: both instances read "no row" before either writes — both
//     pass isDebounced (documented expected behavior); the subsequent UPSERTs
//     are still idempotent and a third instance correctly sees the row.

describe("WebhookDebounceRepository — multi-instance concurrency", () => {
  let repoA: WebhookDebounceRepository;
  let repoB: WebhookDebounceRepository;

  const WINDOW_MS = 5_000;

  beforeEach(() => {
    repoA = new (WebhookDebounceRepository as any)();
    repoB = new (WebhookDebounceRepository as any)();
    store.clear();
    currentWhereProjectId = null;
    currentNotInIds = null;
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── 7. Cross-instance visibility ─────────────────────────────────────────────
  //
  // Instance A triggers analysis and records it in the shared DB.  Instance B
  // checks the same project afterwards and must see the debounce row — it
  // should not fire a second analysis.

  it("instance B sees the debounce window written by instance A (shared DB state)", async () => {
    vi.useFakeTimers();
    const projectId = "proj-cross-instance";

    // Instance A: no prior row → not debounced → triggers → records row
    expect(await repoA.isDebounced(projectId, WINDOW_MS)).toBe(false);
    await repoA.markTriggered(projectId);

    // Instance B: checks same project — the shared store now has the row
    expect(await repoB.isDebounced(projectId, WINDOW_MS)).toBe(true);
  });

  // ── 8. UPSERT idempotency under concurrent writes ────────────────────────────
  //
  // Both instances call markTriggered concurrently (Promise.all).  The
  // ON CONFLICT DO UPDATE semantics guarantee exactly one row exists after both
  // writes complete, and neither call throws.  Any subsequent reader sees a
  // consistent, debounced row.

  it("concurrent markTriggered calls are idempotent: one row, no errors, subsequent reads return true", async () => {
    vi.useFakeTimers();
    const projectId = "proj-concurrent-write";

    // Both instances write simultaneously — should not throw
    await Promise.all([
      repoA.markTriggered(projectId),
      repoB.markTriggered(projectId),
    ]);

    // Exactly one row in the store (upsert, not duplicate insert)
    expect(store.has(projectId)).toBe(true);
    expect([...store.keys()].filter((k) => k === projectId)).toHaveLength(1);

    // A third instance (or the same ones) all see the debounce as active
    const repoC = new (WebhookDebounceRepository as any)();
    expect(await repoC.isDebounced(projectId, WINDOW_MS)).toBe(true);
  });

  // ── 9. Race: both instances read empty store before either writes ─────────────
  //
  // This documents the known limitation of a check-then-act pattern without
  // a DB-level advisory lock or SELECT FOR UPDATE: if two instances read the
  // table before either has written, both will see no row and both will decide
  // to trigger.  The test asserts this documented behavior (both pass) and then
  // confirms the subsequent UPSERTs remain idempotent so the DB is still
  // consistent for any future reader.

  it("race: both instances read no-row before either writes — both pass, UPSERTs remain idempotent", async () => {
    vi.useFakeTimers();
    const projectId = "proj-race";

    // Simulate "simultaneous" reads: Promise.all causes both isDebounced calls
    // to run before any markTriggered has a chance to write.  With our
    // synchronous in-memory mock this is exact; with a real async DB the
    // network round-trips overlap in the same way under high concurrency.
    const [debounced1, debounced2] = await Promise.all([
      repoA.isDebounced(projectId, WINDOW_MS),
      repoB.isDebounced(projectId, WINDOW_MS),
    ]);

    // Both read an empty store → both return false → both would trigger.
    // This is the documented expected behavior (check-then-act race).
    expect(debounced1).toBe(false);
    expect(debounced2).toBe(false);

    // Both instances then write (UPSERT) — must not throw, must be idempotent
    await Promise.all([
      repoA.markTriggered(projectId),
      repoB.markTriggered(projectId),
    ]);

    // One consistent row exists after both writes
    expect(store.has(projectId)).toBe(true);
    expect([...store.keys()].filter((k) => k === projectId)).toHaveLength(1);

    // Any future reader (a third instance) correctly sees the debounce
    const repoC = new (WebhookDebounceRepository as any)();
    expect(await repoC.isDebounced(projectId, WINDOW_MS)).toBe(true);
  });

  // ── 10. Cross-instance expiry ─────────────────────────────────────────────────
  //
  // Instance A writes; instance B reads within the window (debounced); the
  // clock advances past the window; instance B reads again (not debounced).
  // Confirms the timestamp expiry logic is symmetric across instances.

  it("debounce window expiry is visible to all instances (cross-instance clock expiry)", async () => {
    vi.useFakeTimers();
    const projectId = "proj-cross-expiry";

    // Instance A records the trigger
    await repoA.markTriggered(projectId);

    // Instance B reads within the window
    expect(await repoB.isDebounced(projectId, WINDOW_MS)).toBe(true);

    // Clock advances past the window
    vi.advanceTimersByTime(WINDOW_MS + 1);

    // Instance B (and A) now see the row as expired
    expect(await repoB.isDebounced(projectId, WINDOW_MS)).toBe(false);
    expect(await repoA.isDebounced(projectId, WINDOW_MS)).toBe(false);
  });
});

// ─── Interleaved-delete tests ─────────────────────────────────────────────────
//
// These tests simulate the race window where a row is deleted (by a concurrent
// pruner or manual cleanup) *between* the isDebounced read and the markTriggered
// write.  The store.clear() call stands in for an external DELETE that removes
// the row after isDebounced has already returned true.
//
// Two scenarios are covered:
//  11. Happy path: isDebounced sees an existing row (returns true), the row is
//      then externally deleted, markTriggered issues a fresh INSERT (not an
//      UPDATE), no error is thrown, and a subsequent isDebounced returns true.
//  12. Fail-open path: same setup, but markTriggered's INSERT also fails (e.g.
//      transient DB error after the delete).  markTriggered must swallow the
//      error, and isDebounced correctly returns false (no row in the store).

describe("WebhookDebounceRepository — interleaved delete", () => {
  let repo: WebhookDebounceRepository;

  const WINDOW_MS = 5_000;

  beforeEach(() => {
    repo = new (WebhookDebounceRepository as any)();
    store.clear();
    currentWhereProjectId = null;
    currentNotInIds = null;
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── 11. Row deleted between isDebounced and markTriggered ─────────────────────
  //
  // isDebounced reads the store and sees a fresh row → returns true.
  // An external actor (pruner / manual cleanup) then deletes the row.
  // markTriggered is called: because the row is now gone, the INSERT path
  // runs (no conflict), a fresh row is created, and no error is thrown.
  // A subsequent isDebounced call must return true (fresh row is within window).

  it("fresh INSERT after external delete: no error, new row created, subsequent isDebounced returns true", async () => {
    vi.useFakeTimers();
    const projectId = "proj-delete-between";

    // Seed an initial row so isDebounced returns true
    await repo.markTriggered(projectId);
    expect(await repo.isDebounced(projectId, WINDOW_MS)).toBe(true);

    // Simulate external deletion of the row (pruner / manual DELETE)
    store.clear();

    // markTriggered must not throw — it should INSERT a fresh row
    await expect(repo.markTriggered(projectId)).resolves.toBeUndefined();

    // The fresh row must be present in the store
    expect(store.has(projectId)).toBe(true);

    // A subsequent isDebounced call should see the fresh row and return true
    expect(await repo.isDebounced(projectId, WINDOW_MS)).toBe(true);
  });

  // ── 12. Fail-open: write error after external delete ─────────────────────────
  //
  // Same setup as test 11, but markTriggered's INSERT also throws (transient
  // DB error).  markTriggered must swallow the error (fail-open).  After the
  // failed write, isDebounced should return false because no row exists.

  it("fail-open: markTriggered swallows write error after delete, isDebounced returns false", async () => {
    vi.useFakeTimers();
    const projectId = "proj-write-error-after-delete";

    // Seed an initial row
    await repo.markTriggered(projectId);
    expect(await repo.isDebounced(projectId, WINDOW_MS)).toBe(true);

    // Simulate external deletion
    store.clear();

    // Override the insert mock to throw, simulating a transient DB error
    const { db } = await import("@workspace/db");
    const originalInsert = db.insert;
    (db as any).insert = () => {
      throw new Error("DB connection refused during INSERT");
    };

    try {
      // markTriggered must not propagate the error — it swallows it (fail-open)
      await expect(repo.markTriggered(projectId)).resolves.toBeUndefined();

      // No row was written because the INSERT failed
      expect(store.has(projectId)).toBe(false);

      // isDebounced correctly returns false — no row in the store
      expect(await repo.isDebounced(projectId, WINDOW_MS)).toBe(false);
    } finally {
      (db as any).insert = originalInsert;
    }
  });
});

// ─── pruneOrphaned tests ──────────────────────────────────────────────────────
//
// These tests verify that pruneOrphaned() correctly removes rows for project
// IDs that no longer exist while leaving live rows untouched.
//
// Tests
// ─────
//  13. Orphaned rows are deleted; live rows are untouched.
//  14. No rows are deleted when every row's project still exists.
//  15. All rows are deleted when existingProjectIds is empty (no projects left).
//  16. No rows are deleted when the table is already empty.
//  17. Fail-open: pruneOrphaned returns 0 and does not throw on a DB error.
//  18. Concurrent safety: a markTriggered during pruneOrphaned leaves one
//      consistent row for the live project.

describe("WebhookDebounceRepository — pruneOrphaned", () => {
  let repo: WebhookDebounceRepository;

  const WINDOW_MS = 5_000;

  beforeEach(() => {
    repo = new (WebhookDebounceRepository as any)();
    store.clear();
    currentWhereProjectId = null;
    currentNotInIds = null;
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── 13. Orphaned rows deleted; live rows untouched ────────────────────────────

  it("deletes orphaned rows and leaves live rows untouched", async () => {
    vi.useFakeTimers();

    // Seed three projects
    await repo.markTriggered("proj-live");
    await repo.markTriggered("proj-orphan-1");
    await repo.markTriggered("proj-orphan-2");
    expect(store.size).toBe(3);

    // Only proj-live still exists
    const deleted = await repo.pruneOrphaned(["proj-live"]);

    // Two orphaned rows removed, one live row preserved
    expect(deleted).toBe(2);
    expect(store.has("proj-live")).toBe(true);
    expect(store.has("proj-orphan-1")).toBe(false);
    expect(store.has("proj-orphan-2")).toBe(false);
  });

  // ── 14. No deletions when every project still exists ─────────────────────────

  it("deletes nothing when every debounce row belongs to an existing project", async () => {
    vi.useFakeTimers();

    await repo.markTriggered("proj-a");
    await repo.markTriggered("proj-b");
    expect(store.size).toBe(2);

    const deleted = await repo.pruneOrphaned(["proj-a", "proj-b"]);

    expect(deleted).toBe(0);
    expect(store.size).toBe(2);
  });

  // ── 15. Empty existingProjectIds deletes all rows ─────────────────────────────

  it("deletes all rows when existingProjectIds is empty (no projects remain)", async () => {
    vi.useFakeTimers();

    await repo.markTriggered("proj-x");
    await repo.markTriggered("proj-y");
    expect(store.size).toBe(2);

    const deleted = await repo.pruneOrphaned([]);

    expect(deleted).toBe(2);
    expect(store.size).toBe(0);
  });

  // ── 16. Empty table is a no-op ────────────────────────────────────────────────

  it("returns 0 and does not error when the table is already empty", async () => {
    expect(store.size).toBe(0);

    const deleted = await repo.pruneOrphaned(["proj-does-not-matter"]);

    expect(deleted).toBe(0);
    expect(store.size).toBe(0);
  });

  // ── 17. Fail-open: DB error returns 0 without throwing ───────────────────────

  it("returns 0 and does not throw when the DB delete throws", async () => {
    vi.useFakeTimers();

    await repo.markTriggered("proj-err");
    expect(store.size).toBe(1);

    // Override delete to throw
    const { db } = await import("@workspace/db");
    const originalDelete = (db as any).delete;
    (db as any).delete = () => {
      throw new Error("DB connection refused during DELETE");
    };

    try {
      const deleted = await repo.pruneOrphaned([]);
      // Must not throw and must return 0 (fail-open)
      expect(deleted).toBe(0);
    } finally {
      (db as any).delete = originalDelete;
    }
  });

  // ── 18. Concurrent safety: markTriggered during pruneOrphaned ─────────────────
  //
  // Simulate the race where a live project's markTriggered write happens
  // concurrently with pruneOrphaned.  Because the in-memory mock is
  // synchronous, we verify the post-condition: after both complete, the live
  // project has exactly one row and the orphaned project has been removed.

  it("leaves one consistent row when markTriggered races with pruneOrphaned", async () => {
    vi.useFakeTimers();

    // Seed an orphaned project and a live project
    await repo.markTriggered("proj-orphan");
    await repo.markTriggered("proj-live");
    expect(store.size).toBe(2);

    // Both operations run concurrently
    await Promise.all([
      repo.pruneOrphaned(["proj-live"]),
      repo.markTriggered("proj-live"),
    ]);

    // Orphaned row is gone; live project has exactly one consistent row
    expect(store.has("proj-orphan")).toBe(false);
    expect(store.has("proj-live")).toBe(true);
    expect([...store.keys()].filter((k) => k === "proj-live")).toHaveLength(1);

    // Live project's row is within the debounce window
    expect(await repo.isDebounced("proj-live", WINDOW_MS)).toBe(true);
  });
});
