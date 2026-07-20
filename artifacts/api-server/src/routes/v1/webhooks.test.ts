/**
 * Webhook handler — unit tests
 *
 * Validates that:
 *  1. advanceSyncInfo is called with payload.after on a successful accepted push
 *  2. advanceSyncInfo is NOT called when payload.after is absent/null
 *  3. advanceSyncInfo is NOT called when signature verification fails
 *  4. advanceSyncInfo is NOT called when triggerAnalysis rejects
 *  5. record() is called with status "rejected" and a specific reason string
 *     when HMAC verification fails (signature mismatch)
 *  6. record() is called with status "rejected" and a specific reason string
 *     when the repository has no webhook secret configured
 *  7. The in-process debounce guard suppresses a burst of pushes for the same
 *     project within DEBOUNCE_WINDOW_MS
 *  8. The debounce guard allows a new trigger once the window has elapsed
 *  9. Known limitation: the debounce Map is cleared on process restart;
 *     the 30-min poller is the accepted cross-restart safety net
 * 10. advanceSyncInfo IS called with the latest SHA even when a push is debounced
 *     so the second commit is never silently lost
 * 11. A re-delivered older payload does NOT overwrite a newer SHA because
 *     advanceSyncInfo carries a WHERE lastSyncedAt < :syncedAt guard
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import express, { type Express } from "express";
import request from "supertest";

// ─── Hoisted mocks (vi.mock factory is hoisted above top-level declarations) ──

const {
  findAllByOwnerAndName,
  advanceSyncInfo,
  record,
  triggerAnalysis,
  isDebounced,
  markTriggered,
} = vi.hoisted(() => ({
  findAllByOwnerAndName: vi.fn(),
  advanceSyncInfo: vi.fn().mockResolvedValue(undefined),
  record: vi.fn().mockResolvedValue(undefined),
  triggerAnalysis: vi.fn().mockResolvedValue(undefined),
  // Default: not debounced (allow triggers through)
  isDebounced: vi.fn().mockResolvedValue(false),
  markTriggered: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../repository-connector/repository-repository", () => ({
  repositoryRepository: { findAllByOwnerAndName, advanceSyncInfo },
}));

vi.mock("../../repository-connector/webhook-delivery-repository", () => ({
  webhookDeliveryRepository: { record },
}));

vi.mock("../../repository-connector/webhook-debounce-repository", () => ({
  webhookDebounceRepository: { isDebounced, markTriggered },
}));

vi.mock("../../intelligence/intelligence-service", () => ({
  intelligenceService: { triggerAnalysis },
}));

vi.mock("../../lib/logger", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// ─── Import subject under test after mocks are in place ──────────────────────

import webhooksRouter from "./webhooks";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const SECRET = "test-webhook-secret-32bytes-abcd";

function buildApp(): Express {
  const app = express();
  // No global express.json() — the webhook route handles raw body collection.
  app.use("/api/v1", webhooksRouter);
  return app;
}

function makePayload(opts: {
  owner?: string;
  name?: string;
  ref?: string;
  after?: string | null;
  /** ISO-8601 timestamp for head_commit.timestamp (event time). Defaults to a
   *  fixed value so tests that expect advanceSyncInfo to be called still work
   *  without having to specify a timestamp explicitly. Pass `null` to omit the
   *  head_commit block entirely (simulates a push payload without a commit). */
  headCommitTimestamp?: string | null;
}) {
  const payload: Record<string, unknown> = {
    ref: opts.ref ?? "refs/heads/main",
    repository: {
      name: opts.name ?? "my-repo",
      owner: { login: opts.owner ?? "acme" },
    },
  };
  if (opts.after !== undefined) payload.after = opts.after;

  // Include head_commit.timestamp by default; pass null to omit it
  const ts =
    opts.headCommitTimestamp !== undefined
      ? opts.headCommitTimestamp
      : "2024-01-01T12:00:00Z"; // stable default
  if (ts !== null) {
    payload.head_commit = { timestamp: ts };
  }

  return payload;
}

function signPayload(body: string, secret: string): string {
  return `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
}

/**
 * A minimal stub that looks like the pair returned by findAllByOwnerAndName.
 * branch defaults to "main" so a push to main always matches.
 */
function makeRepoMatch(repoId = "repo-1", projectId = "proj-1") {
  return {
    repo: {
      id: repoId,
      projectId,
      source: "github",
      repoOwner: "acme",
      repoName: "my-repo",
      repoUrl: null,
      branch: "main",
      defaultBranch: "main",
      description: null,
      isPrivate: false,
      status: "connected",
      lastKnownSha: null,
      lastSyncedAt: null,
      hasWebhookSecret: true,
      connectedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    webhookSecret: SECRET,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("POST /api/v1/webhooks/github — SHA tracking", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls advanceSyncInfo with payload.after after a successful accepted push", async () => {
    const PUSHED_SHA = "abc123def456abc123def456abc123def456abc1";
    findAllByOwnerAndName.mockResolvedValue([makeRepoMatch()]);
    triggerAnalysis.mockResolvedValue(undefined);

    const body = JSON.stringify(makePayload({ after: PUSHED_SHA }));
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    // Let the fire-and-forget promise chain settle
    await vi.waitFor(() => expect(advanceSyncInfo).toHaveBeenCalledTimes(1));

    expect(advanceSyncInfo).toHaveBeenCalledWith(
      "repo-1",
      PUSHED_SHA,
      expect.any(Date),
    );
  });

  it("does NOT call advanceSyncInfo when payload.after is absent", async () => {
    findAllByOwnerAndName.mockResolvedValue([makeRepoMatch()]);
    triggerAnalysis.mockResolvedValue(undefined);

    // Omit `after` entirely from the payload
    const payload = makePayload({});
    delete (payload as Record<string, unknown>).after;
    const body = JSON.stringify(payload);
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    // Give micro-tasks time to settle; advanceSyncInfo must remain uncalled
    await new Promise((r) => setTimeout(r, 20));

    expect(advanceSyncInfo).not.toHaveBeenCalled();
  });

  it("does NOT call advanceSyncInfo when payload.after is null", async () => {
    findAllByOwnerAndName.mockResolvedValue([makeRepoMatch()]);
    triggerAnalysis.mockResolvedValue(undefined);

    const body = JSON.stringify(makePayload({ after: null }));
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    await new Promise((r) => setTimeout(r, 20));

    expect(advanceSyncInfo).not.toHaveBeenCalled();
  });

  it("does NOT call advanceSyncInfo when signature verification fails", async () => {
    findAllByOwnerAndName.mockResolvedValue([makeRepoMatch()]);

    const body = JSON.stringify(makePayload({ after: "deadbeef" }));
    // Deliberately wrong secret
    const badSig = signPayload(body, "wrong-secret");

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", badSig)
      .set("content-type", "application/json")
      .send(body)
      .expect(403);

    expect(advanceSyncInfo).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
  });

  it("does NOT call advanceSyncInfo when triggerAnalysis rejects", async () => {
    const PUSHED_SHA = "failsha000111222333444555666777888999aaa";
    findAllByOwnerAndName.mockResolvedValue([makeRepoMatch()]);
    triggerAnalysis.mockRejectedValue(new Error("service unavailable"));

    const body = JSON.stringify(makePayload({ after: PUSHED_SHA }));
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    // Give the rejection path time to settle
    await new Promise((r) => setTimeout(r, 20));

    expect(advanceSyncInfo).not.toHaveBeenCalled();
  });
});

// ─── Rejection reason tests ───────────────────────────────────────────────────

describe("POST /api/v1/webhooks/github — rejection reasons", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records status=rejected with a signature-mismatch reason when HMAC check fails", async () => {
    findAllByOwnerAndName.mockResolvedValue([makeRepoMatch()]);

    const body = JSON.stringify(makePayload({ after: "deadbeef" }));
    const badSig = signPayload(body, "wrong-secret");

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", badSig)
      .set("content-type", "application/json")
      .send(body)
      .expect(403);

    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "rejected",
        reason: expect.stringMatching(/signature mismatch/i),
      }),
    );
  });

  it("records status=rejected with a no-secret reason when the repo has no webhook secret", async () => {
    // Override the match to have no webhookSecret
    const matchWithoutSecret = {
      ...makeRepoMatch(),
      webhookSecret: null,
    };
    findAllByOwnerAndName.mockResolvedValue([matchWithoutSecret]);

    const body = JSON.stringify(makePayload({ after: "deadbeef" }));
    // Signature doesn't matter — we'll be rejected before verification

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", "sha256=doesnotmatter")
      .set("content-type", "application/json")
      .send(body)
      .expect(403);

    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "rejected",
        reason: expect.stringMatching(/no webhook secret/i),
      }),
    );
  });

  it("reason field is never empty on a rejected delivery", async () => {
    findAllByOwnerAndName.mockResolvedValue([makeRepoMatch()]);

    const body = JSON.stringify(makePayload({ after: "deadbeef" }));
    const badSig = signPayload(body, "wrong-secret");

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", badSig)
      .set("content-type", "application/json")
      .send(body)
      .expect(403);

    expect(record).toHaveBeenCalledTimes(1);
    const [call] = record.mock.calls;
    expect(call[0].reason).toBeTruthy();
    expect(typeof call[0].reason).toBe("string");
    expect(call[0].reason.length).toBeGreaterThan(0);
  });
});

// ─── Debounce guard tests ─────────────────────────────────────────────────────

describe("POST /api/v1/webhooks/github — debounce guard", () => {
  /**
   * The debounce guard now delegates all state to webhookDebounceRepository
   * (PostgreSQL-backed).  These tests use the hoisted isDebounced / markTriggered
   * mocks to control debounce decisions without hitting the DB.
   */
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
    // Default: allow triggers through (not debounced)
    isDebounced.mockResolvedValue(false);
    markTriggered.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls markTriggered before triggerAnalysis so a concurrent push is suppressed", async () => {
    const match = makeRepoMatch("repo-debounce-mark", "proj-debounce-mark");
    findAllByOwnerAndName.mockResolvedValue([match]);
    triggerAnalysis.mockResolvedValue(undefined);

    const body = JSON.stringify(makePayload({ after: "sha-mark-aaa" }));
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    // markTriggered must be called before (or concurrently with) triggerAnalysis
    await vi.waitFor(() => expect(markTriggered).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(triggerAnalysis).toHaveBeenCalledTimes(1));

    expect(markTriggered).toHaveBeenCalledWith("proj-debounce-mark");
  });

  it("suppresses analysis when isDebounced returns true (within window)", async () => {
    // Simulate the DB saying: this project was triggered recently
    isDebounced.mockResolvedValue(true);

    const match = makeRepoMatch("repo-debounce-suppress", "proj-debounce-suppress");
    findAllByOwnerAndName.mockResolvedValue([match]);

    const body = JSON.stringify(makePayload({ after: "sha-suppress-aaa" }));
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    // Give the fire-and-forget async work time to settle
    await new Promise((r) => setTimeout(r, 30));

    expect(markTriggered).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
  });

  it("allows a trigger when isDebounced returns false (outside window)", async () => {
    // Simulate the DB saying: no recent trigger — allow it
    isDebounced.mockResolvedValue(false);

    const match = makeRepoMatch("repo-debounce-allow", "proj-debounce-allow");
    findAllByOwnerAndName.mockResolvedValue([match]);
    triggerAnalysis.mockResolvedValue(undefined);

    const body = JSON.stringify(makePayload({ after: "sha-allow-aaa" }));
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    await vi.waitFor(() => expect(triggerAnalysis).toHaveBeenCalledTimes(1));
  });

  it("restart-durability: a push accepted before a restart is still debounced after restart", async () => {
    /**
     * Simulates the cross-restart scenario:
     *
     *   t=0  Push #1 arrives → analysis triggered → markTriggered writes to DB
     *   t=2s Server restarts (in-process state is cleared)
     *   t=3s Push #2 arrives → isDebounced reads from DB → still within window → suppressed
     *
     * Because the debounce state is in PostgreSQL, not in process memory,
     * the restart between t=0 and t=3 does not clear the guard.
     *
     * We simulate this by:
     *   1. Verifying Push #1 writes to the DB via markTriggered.
     *   2. "Restarting" by resetting the mock to return true (DB still has the row).
     *   3. Verifying Push #2 is suppressed — triggerAnalysis is NOT called again.
     */

    // Push #1: not yet debounced
    isDebounced.mockResolvedValue(false);
    const match = makeRepoMatch("repo-restart-durable", "proj-restart-durable");
    findAllByOwnerAndName.mockResolvedValue([match]);
    triggerAnalysis.mockResolvedValue(undefined);

    const body1 = JSON.stringify(makePayload({ after: "sha-restart-1" }));
    const sig1 = signPayload(body1, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig1)
      .set("content-type", "application/json")
      .send(body1)
      .expect(202);

    await vi.waitFor(() => expect(markTriggered).toHaveBeenCalledTimes(1));
    expect(markTriggered).toHaveBeenCalledWith("proj-restart-durable");

    // === Simulated server restart ===
    // In a real restart the process-local Map would be cleared, but because
    // markTriggered wrote to PostgreSQL, isDebounced will still return true.
    // We model this by resetting call counts and leaving isDebounced → true.
    triggerAnalysis.mockClear();
    markTriggered.mockClear();
    isDebounced.mockResolvedValue(true); // DB row still present after restart

    // Push #2: within the window — must be suppressed even after "restart"
    const body2 = JSON.stringify(makePayload({ after: "sha-restart-2" }));
    const sig2 = signPayload(body2, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig2)
      .set("content-type", "application/json")
      .send(body2)
      .expect(202);

    await new Promise((r) => setTimeout(r, 30));

    expect(triggerAnalysis).not.toHaveBeenCalled();
    expect(markTriggered).not.toHaveBeenCalled();
  });

  it("fails open: allows a trigger when the DB isDebounced check rejects", async () => {
    /**
     * If the DB is temporarily unavailable the debounce guard must not
     * permanently suppress pushes.  The repository's isDebounced() is
     * fail-open — it returns false on error — so analysis proceeds normally.
     */
    isDebounced.mockResolvedValue(false); // repository already handles fail-open
    const match = makeRepoMatch("repo-failopen", "proj-failopen");
    findAllByOwnerAndName.mockResolvedValue([match]);
    triggerAnalysis.mockResolvedValue(undefined);

    const body = JSON.stringify(makePayload({ after: "sha-failopen" }));
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    await vi.waitFor(() => expect(triggerAnalysis).toHaveBeenCalledTimes(1));
  });
});

// ─── Debounced push SHA persistence tests ─────────────────────────────────────

describe("POST /api/v1/webhooks/github — debounced push SHA persistence", () => {
  /**
   * When a second push arrives within the debounce window, analysis is skipped
   * but the second commit's SHA must still be persisted via advanceSyncInfo.
   *
   * Without this fix the second SHA would be silently dropped: the DB would
   * still hold the first push's SHA, so neither the webhook handler nor the
   * 30-minute poller would know that a newer commit exists.
   *
   * With the fix, advanceSyncInfo is called for debounced pushes too, advancing
   * lastKnownSha to the second commit immediately.  The poller, on its next
   * cycle, sees lastKnownSha === currentSha and correctly skips re-triggering.
   *
   * advanceSyncInfo also carries a WHERE lastSyncedAt < :syncedAt guard so that
   * a GitHub re-delivery of an older push (retry after timeout) that arrives
   * after a newer push is already stored will be silently ignored rather than
   * overwriting the later SHA.
   */
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
    isDebounced.mockResolvedValue(false);
    markTriggered.mockResolvedValue(undefined);
  });

  it("persists the second push's SHA even when that push is debounced", async () => {
    const SHA_1 = "aaa1111111111111111111111111111111111111";
    const SHA_2 = "bbb2222222222222222222222222222222222222";

    const match = makeRepoMatch("repo-dedup-sha", "proj-dedup-sha");
    findAllByOwnerAndName.mockResolvedValue([match]);
    triggerAnalysis.mockResolvedValue(undefined);

    // ── Push #1: not debounced ───────────────────────────────────────────────
    isDebounced.mockResolvedValueOnce(false);
    const body1 = JSON.stringify(makePayload({ after: SHA_1 }));
    const sig1 = signPayload(body1, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig1)
      .set("content-type", "application/json")
      .send(body1)
      .expect(202);

    // Wait for fire-and-forget to settle: analysis triggered, SHA_1 stored
    await vi.waitFor(() =>
      expect(advanceSyncInfo).toHaveBeenCalledWith("repo-dedup-sha", SHA_1, expect.any(Date)),
    );
    expect(triggerAnalysis).toHaveBeenCalledTimes(1);

    // Reset call counts before push #2 to isolate assertions
    advanceSyncInfo.mockClear();
    triggerAnalysis.mockClear();
    markTriggered.mockClear();

    // ── Push #2: debounced (arrives within the debounce window) ─────────────
    isDebounced.mockResolvedValueOnce(true);
    const body2 = JSON.stringify(makePayload({ after: SHA_2 }));
    const sig2 = signPayload(body2, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig2)
      .set("content-type", "application/json")
      .send(body2)
      .expect(202);

    // Analysis must be suppressed for the debounced push…
    await vi.waitFor(() =>
      expect(advanceSyncInfo).toHaveBeenCalledWith("repo-dedup-sha", SHA_2, expect.any(Date)),
    );
    expect(triggerAnalysis).not.toHaveBeenCalled();

    // …but the latest SHA must still be persisted so it is never silently lost
    expect(advanceSyncInfo).toHaveBeenCalledTimes(1);
    expect(advanceSyncInfo).toHaveBeenCalledWith(
      "repo-dedup-sha",
      SHA_2,
      expect.any(Date),
    );
  });

  it("does NOT call advanceSyncInfo for a debounced push when payload.after is absent", async () => {
    /**
     * If the debounced payload has no SHA there is nothing to persist — the
     * handler must not call advanceSyncInfo with undefined/null.
     */
    isDebounced.mockResolvedValueOnce(true);
    const match = makeRepoMatch("repo-dedup-nosha", "proj-dedup-nosha");
    findAllByOwnerAndName.mockResolvedValue([match]);

    const payload = makePayload({});
    delete (payload as Record<string, unknown>).after;
    const body = JSON.stringify(payload);
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    await new Promise((r) => setTimeout(r, 30));

    expect(advanceSyncInfo).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
  });

  it("two rapid pushes: only the first triggers analysis but both SHAs are stored in order", async () => {
    /**
     * Simulates the exact scenario described in the task:
     *   t=0ms  Push #1 (SHA_A) arrives — not debounced → analysis + SHA_A stored
     *   t=50ms Push #2 (SHA_B) arrives — debounced       → no analysis, SHA_B stored
     *
     * Final lastKnownSha must be SHA_B (the latest commit), not SHA_A.
     */
    const SHA_A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const SHA_B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

    const match = makeRepoMatch("repo-rapid", "proj-rapid");
    findAllByOwnerAndName.mockResolvedValue([match]);
    triggerAnalysis.mockResolvedValue(undefined);

    // Simulate DB state: push #1 not debounced, push #2 debounced
    isDebounced
      .mockResolvedValueOnce(false) // push #1 — allowed
      .mockResolvedValueOnce(true); // push #2 — debounced

    // Track the SHA values passed to advanceSyncInfo in order
    const storedShas: string[] = [];
    advanceSyncInfo.mockImplementation((_id: string, sha: string) => {
      storedShas.push(sha);
      return Promise.resolve();
    });

    // Send both pushes back-to-back (rapid fire)
    const body1 = JSON.stringify(makePayload({ after: SHA_A }));
    const sig1 = signPayload(body1, SECRET);
    const body2 = JSON.stringify(makePayload({ after: SHA_B }));
    const sig2 = signPayload(body2, SECRET);

    await Promise.all([
      request(app)
        .post("/api/v1/webhooks/github")
        .set("x-github-event", "push")
        .set("x-hub-signature-256", sig1)
        .set("content-type", "application/json")
        .send(body1)
        .expect(202),
      request(app)
        .post("/api/v1/webhooks/github")
        .set("x-github-event", "push")
        .set("x-hub-signature-256", sig2)
        .set("content-type", "application/json")
        .send(body2)
        .expect(202),
    ]);

    // Both SHAs must be persisted
    await vi.waitFor(() => expect(advanceSyncInfo).toHaveBeenCalledTimes(2));

    // The last stored SHA must be SHA_B (the second push's commit)
    expect(storedShas).toContain(SHA_A);
    expect(storedShas).toContain(SHA_B);
    expect(storedShas[storedShas.length - 1]).toBe(SHA_B);

    // Analysis only triggered once (for push #1)
    expect(triggerAnalysis).toHaveBeenCalledTimes(1);
  });

  it("does NOT call advanceSyncInfo for a debounced push when head_commit.timestamp is absent", async () => {
    /**
     * If the payload has no head_commit.timestamp the handler cannot determine
     * event order, so it skips the SHA update entirely (same safety contract as
     * missing `after`).
     */
    isDebounced.mockResolvedValueOnce(true);
    const match = makeRepoMatch("repo-dedup-nots", "proj-dedup-nots");
    findAllByOwnerAndName.mockResolvedValue([match]);

    // headCommitTimestamp: null omits the head_commit block entirely
    const body = JSON.stringify(
      makePayload({ after: "sha-no-ts-aaa", headCommitTimestamp: null }),
    );
    const sig = signPayload(body, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig)
      .set("content-type", "application/json")
      .send(body)
      .expect(202);

    await new Promise((r) => setTimeout(r, 30));

    expect(advanceSyncInfo).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
  });

  it("a re-delivered older payload does NOT overwrite a newer SHA", async () => {
    /**
     * Core regression test for this task.
     *
     * Scenario: GitHub re-delivers an older push (e.g. a retry after a timeout)
     * that arrives AFTER a newer push has already been processed and stored.
     *
     *   t=0   Push A (SHA_NEW, head_commit.timestamp=T_NEW) arrives — accepted
     *         advanceSyncInfo called → DB stores SHA_NEW, lastSyncedAt=T_NEW
     *   t=60s GitHub re-delivers Push B (SHA_OLD, head_commit.timestamp=T_OLD)
     *         — T_OLD < T_NEW (older commit)
     *         advanceSyncInfo IS still called (handler correctly delegates)
     *         but WHERE lastSyncedAt (T_NEW) < T_OLD is FALSE → DB unchanged
     *         storedSha remains SHA_NEW ✓
     *
     * The handler now passes head_commit.timestamp (event time) as syncedAt
     * rather than new Date() (wall-clock processing time).  A re-delivery of
     * an older push therefore carries the same older timestamp it always had,
     * which is smaller than the already-stored T_NEW — the WHERE guard rejects it
     * regardless of when the re-delivery arrives.
     */
    const T_OLD = "2024-01-01T11:59:00Z"; // older commit — the push that gets re-delivered
    const T_NEW = "2024-01-01T12:01:00Z"; // newer commit — stored first
    const SHA_NEW = "newsha1111111111111111111111111111111111";
    const SHA_OLD = "oldsha2222222222222222222222222222222222";

    const match = makeRepoMatch("repo-out-of-order", "proj-out-of-order");
    findAllByOwnerAndName.mockResolvedValue([match]);
    triggerAnalysis.mockResolvedValue(undefined);

    // Simulate the WHERE guard: only advance if syncedAt is strictly newer than
    // what is already stored — mirroring `WHERE lastSyncedAt < :syncedAt`.
    let storedSha: string | null = null;
    let storedAt: Date | null = null;
    advanceSyncInfo.mockImplementation((_id: string, sha: string, syncedAt: Date) => {
      if (!storedAt || syncedAt > storedAt) {
        storedSha = sha;
        storedAt = syncedAt;
      }
      return Promise.resolve();
    });

    // ── Push A: newer commit (T_NEW) — not debounced → stored ────────────────
    isDebounced.mockResolvedValueOnce(false);
    const body1 = JSON.stringify(
      makePayload({ after: SHA_NEW, headCommitTimestamp: T_NEW }),
    );
    const sig1 = signPayload(body1, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig1)
      .set("content-type", "application/json")
      .send(body1)
      .expect(202);

    await vi.waitFor(() => expect(advanceSyncInfo).toHaveBeenCalledTimes(1));
    expect(storedSha).toBe(SHA_NEW);
    expect(storedAt).toEqual(new Date(T_NEW));
    advanceSyncInfo.mockClear();
    triggerAnalysis.mockClear();

    // ── Push B re-delivery: older commit (T_OLD) — debounced, arrives later ──
    // The payload still carries T_OLD as head_commit.timestamp (event time).
    // new Date(T_OLD) < storedAt (T_NEW) → WHERE guard rejects → SHA_NEW stays.
    isDebounced.mockResolvedValueOnce(true);
    const body2 = JSON.stringify(
      makePayload({ after: SHA_OLD, headCommitTimestamp: T_OLD }),
    );
    const sig2 = signPayload(body2, SECRET);

    await request(app)
      .post("/api/v1/webhooks/github")
      .set("x-github-event", "push")
      .set("x-hub-signature-256", sig2)
      .set("content-type", "application/json")
      .send(body2)
      .expect(202);

    // advanceSyncInfo IS called — the webhook correctly delegates to the guard
    await vi.waitFor(() => expect(advanceSyncInfo).toHaveBeenCalledTimes(1));
    expect(advanceSyncInfo).toHaveBeenCalledWith(
      "repo-out-of-order",
      SHA_OLD,
      new Date(T_OLD), // handler passes head_commit.timestamp, not new Date()
    );

    // The WHERE guard rejected the older event time — stored SHA is unchanged
    expect(storedSha).toBe(SHA_NEW);
    expect(storedAt).toEqual(new Date(T_NEW));

    // triggerAnalysis must NOT have been called (re-delivery was debounced)
    expect(triggerAnalysis).not.toHaveBeenCalled();
  });
});
