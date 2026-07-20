/**
 * Webhook handler — unit tests
 *
 * Validates that:
 *  1. updateSyncInfo is called with payload.after on a successful accepted push
 *  2. updateSyncInfo is NOT called when payload.after is absent/null
 *  3. updateSyncInfo is NOT called when signature verification fails
 *  4. updateSyncInfo is NOT called when triggerAnalysis rejects
 *  5. record() is called with status "rejected" and a specific reason string
 *     when HMAC verification fails (signature mismatch)
 *  6. record() is called with status "rejected" and a specific reason string
 *     when the repository has no webhook secret configured
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import crypto from "node:crypto";
import express, { type Express } from "express";
import request from "supertest";

// ─── Hoisted mocks (vi.mock factory is hoisted above top-level declarations) ──

const {
  findAllByOwnerAndName,
  updateSyncInfo,
  record,
  triggerAnalysis,
} = vi.hoisted(() => ({
  findAllByOwnerAndName: vi.fn(),
  updateSyncInfo: vi.fn().mockResolvedValue(undefined),
  record: vi.fn().mockResolvedValue(undefined),
  triggerAnalysis: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../repository-connector/repository-repository", () => ({
  repositoryRepository: { findAllByOwnerAndName, updateSyncInfo },
}));

vi.mock("../../repository-connector/webhook-delivery-repository", () => ({
  webhookDeliveryRepository: { record },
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
}) {
  const payload: Record<string, unknown> = {
    ref: opts.ref ?? "refs/heads/main",
    repository: {
      name: opts.name ?? "my-repo",
      owner: { login: opts.owner ?? "acme" },
    },
  };
  if (opts.after !== undefined) payload.after = opts.after;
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

  it("calls updateSyncInfo with payload.after after a successful accepted push", async () => {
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
    await vi.waitFor(() => expect(updateSyncInfo).toHaveBeenCalledTimes(1));

    expect(updateSyncInfo).toHaveBeenCalledWith(
      "repo-1",
      PUSHED_SHA,
      expect.any(Date),
    );
  });

  it("does NOT call updateSyncInfo when payload.after is absent", async () => {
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

    // Give micro-tasks time to settle; updateSyncInfo must remain uncalled
    await new Promise((r) => setTimeout(r, 20));

    expect(updateSyncInfo).not.toHaveBeenCalled();
  });

  it("does NOT call updateSyncInfo when payload.after is null", async () => {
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

    expect(updateSyncInfo).not.toHaveBeenCalled();
  });

  it("does NOT call updateSyncInfo when signature verification fails", async () => {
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

    expect(updateSyncInfo).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
  });

  it("does NOT call updateSyncInfo when triggerAnalysis rejects", async () => {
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

    expect(updateSyncInfo).not.toHaveBeenCalled();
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
