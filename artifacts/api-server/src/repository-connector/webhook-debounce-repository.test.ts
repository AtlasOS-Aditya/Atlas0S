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

type DebounceRow = { triggeredAt: Date };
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

  return {
    db: {
      select: (columns: Record<string, unknown>) => buildSelectChain(columns),
      insert: (table: unknown) => ({
        values: (vals: { projectId: string; triggeredAt: Date }) =>
          buildInsertChain(table, vals),
      }),
    },
  };
});

// Track the projectId captured from the most recent eq() call so our
// where() mock above can look it up in the store.
let currentWhereProjectId: string | null = null;

vi.mock("drizzle-orm", () => ({
  eq: (_column: unknown, value: string) => {
    currentWhereProjectId = value;
    // Return a sentinel object — our mock db.where() ignores it.
    return { __eq: value };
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

  // ── 6. Fail-open: DB read error allows the trigger ───────────────────────────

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
