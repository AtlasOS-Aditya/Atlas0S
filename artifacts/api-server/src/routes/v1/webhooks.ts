/**
 * GitHub Webhook Route
 *
 * POST /api/v1/webhooks/github
 *   Receives GitHub push event payloads, verifies the HMAC-SHA256 signature,
 *   and triggers an intelligence re-analysis if the pushed ref matches the
 *   project's tracked branch.
 *
 * POST /api/v1/repositories/:id/webhook-secret
 *   Generates (or rotates) the webhook secret for a linked repository and
 *   returns it so the user can paste it into GitHub.
 *
 * GET /api/v1/repositories/:id/webhook-deliveries
 *   Returns the last 10 webhook deliveries for the given repository so users
 *   can verify the integration is working without leaving Atlas OS.
 */
import { Router } from "express";
import crypto from "node:crypto";
import { repositoryRepository } from "../../repository-connector/repository-repository";
import { webhookDeliveryRepository } from "../../repository-connector/webhook-delivery-repository";
import { webhookDebounceRepository } from "../../repository-connector/webhook-debounce-repository";
import { intelligenceService } from "../../intelligence/intelligence-service";
import { logger } from "../../lib/logger";

const router = Router();

// ─── Debounce guard ───────────────────────────────────────────────────────────

/**
 * How long (ms) to suppress a second analysis trigger for the same projectId.
 * Overridable via WEBHOOK_DEBOUNCE_MS env var (e.g. for tests).
 */
const DEBOUNCE_WINDOW_MS = Number(process.env.WEBHOOK_DEBOUNCE_MS ?? 5_000);

/**
 * The debounce state is stored in PostgreSQL via `webhookDebounceRepository`.
 *
 * Each project has at most one row in the `webhook_debounce` table, upserted
 * on every accepted trigger.  Because the state lives outside the process:
 *
 *   • A server restart mid-window does NOT clear the guard — pushes that
 *     arrive after the restart within the same DEBOUNCE_WINDOW_MS are still
 *     debounced correctly.
 *
 *   • Multiple API-server instances share the same PostgreSQL row, so the
 *     guard is consistent across horizontally-scaled deployments.
 *
 * The repository is fail-open: if a DB read/write fails, we allow the trigger
 * rather than silently drop a push.  A transient DB hiccup should degrade
 * gracefully to a possible duplicate analysis, not a missed push.
 *
 * The 30-minute background poller remains the last-resort safety net: once
 * an analysis runs and persists lastKnownSha, the poller skips subsequent
 * cycles for that same commit, making duplicate runs safe and idempotent.
 */

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Verify the `X-Hub-Signature-256` header that GitHub attaches to every
 * webhook delivery.  Compares using a timing-safe equality check.
 */
function verifyGitHubSignature(
  secret: string,
  rawBody: Buffer,
  signatureHeader: string | undefined,
): boolean {
  if (!signatureHeader) return false;

  const expected = `sha256=${crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex")}`;

  // Constant-time comparison to prevent timing attacks
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(signatureHeader, "utf8"),
    );
  } catch {
    // Buffers differ in length — definitely not equal
    return false;
  }
}

// ─── POST /api/v1/webhooks/github ─────────────────────────────────────────────

/**
 * Receives GitHub push events.
 *
 * GitHub delivers a JSON body with an `X-Hub-Signature-256` header.
 * We use `express.raw()` as route-level middleware so we can access the raw
 * bytes needed for HMAC verification (global `express.json()` would consume
 * the buffer before we can verify it).
 */
router.post(
  "/webhooks/github",
  // Parse body as raw Buffer — must come before any JSON parser for this route
  (req, res, next) => {
    // If rawBody was already stored via the global verify callback, skip
    if ((req as any).rawBody) {
      next();
      return;
    }
    // Collect raw bytes manually
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      (req as any).rawBody = Buffer.concat(chunks);
      next();
    });
    req.on("error", next);
  },
  async (req, res) => {
    const rawBody: Buffer | undefined = (req as any).rawBody;
    const signatureHeader = req.headers["x-hub-signature-256"] as string | undefined;
    const eventType = req.headers["x-github-event"] as string | undefined;
    const githubDeliveryId = req.headers["x-github-delivery"] as string | undefined;

    // Only handle push events
    if (eventType !== "push") {
      res.status(200).json({ success: true, message: "Event ignored (not a push)" });
      return;
    }

    if (!rawBody || rawBody.length === 0) {
      res.status(400).json({ success: false, error: "Empty request body" });
      return;
    }

    // Parse the payload to extract repo information
    let payload: {
      ref?: string;
      after?: string;
      repository?: { name?: string; owner?: { login?: string } };
      head_commit?: { timestamp?: string };
    };
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      res.status(400).json({ success: false, error: "Invalid JSON payload" });
      return;
    }

    const repoOwner = payload.repository?.owner?.login;
    const repoName = payload.repository?.name;
    const ref = payload.ref; // e.g. "refs/heads/main"
    const pushedSha = payload.after ?? null; // HEAD commit SHA of the push

    // Use the HEAD commit's own timestamp (event time) as syncedAt rather than
    // wall-clock processing time.  This ensures the advanceSyncInfo guard
    // compares monotonically increasing commit times: a GitHub re-delivery of
    // an older push carries the same (older) head_commit.timestamp, so the
    // WHERE lastSyncedAt < syncedAt clause correctly rejects it even though the
    // re-delivery arrives later in wall-clock time.
    const headCommitTs = payload.head_commit?.timestamp;
    const pushEventTime = headCommitTs ? new Date(headCommitTs) : null;

    const repoFullName = repoOwner && repoName ? `${repoOwner}/${repoName}` : "unknown/unknown";

    if (!repoOwner || !repoName || !ref) {
      res.status(400).json({ success: false, error: "Payload missing repository or ref fields" });
      return;
    }

    // Look up ALL linked repository records for this owner+name.
    // Multiple projects can link the same GitHub repo; we trigger each one.
    const matches = await repositoryRepository.findAllByOwnerAndName(repoOwner, repoName);
    if (matches.length === 0) {
      // Not a repo we know about — acknowledge silently so GitHub doesn't retry
      logger.debug(
        { repoOwner, repoName },
        "GitHub webhook: no matching repository found, ignoring",
      );
      // Record the delivery as ignored
      void webhookDeliveryRepository.record({
        repoFullName,
        ref,
        status: "ignored",
        reason: "Repository not linked to any Atlas OS project",
        githubDeliveryId,
      });
      res.status(200).json({ success: true, message: "Repository not linked, ignored" });
      return;
    }

    // Verify HMAC signature against the first repo's secret.
    // All records for the same repo share the same secret (the secret is
    // per-repository-link, but GitHub sends one payload to one URL, so we
    // verify once and apply to all matched records).
    const { webhookSecret } = matches[0];

    if (!webhookSecret) {
      logger.warn(
        { repoOwner, repoName },
        "GitHub webhook: repository has no webhook secret — rejecting delivery",
      );
      // Record as rejected before responding
      void webhookDeliveryRepository.record({
        repoFullName,
        ref,
        status: "rejected",
        reason: "No webhook secret configured — generate one in project settings",
        githubDeliveryId,
      });
      res.status(403).json({
        success: false,
        error: "No webhook secret configured for this repository. Generate one in project settings.",
      });
      return;
    }

    if (!verifyGitHubSignature(webhookSecret, rawBody, signatureHeader)) {
      logger.warn(
        { repoOwner, repoName },
        "GitHub webhook: signature verification failed",
      );
      void webhookDeliveryRepository.record({
        repoFullName,
        ref,
        status: "rejected",
        reason: "HMAC-SHA256 signature mismatch — secret may be out of sync with GitHub",
        githubDeliveryId,
      });
      res.status(403).json({ success: false, error: "Invalid webhook signature" });
      return;
    }

    const pushedBranch = ref.replace(/^refs\/heads\//, "");

    // Filter to repos whose tracked branch matches the pushed branch
    const toTrigger = matches.filter(({ repo }) => {
      const trackedBranch = repo.branch ?? repo.defaultBranch ?? "main";
      return pushedBranch === trackedBranch;
    });

    if (toTrigger.length === 0) {
      const trackedBranches = matches.map(
        ({ repo }) => repo.branch ?? repo.defaultBranch ?? "main",
      );
      logger.debug(
        { repoOwner, repoName, pushedBranch, trackedBranches },
        "GitHub webhook: push is to a non-tracked branch, ignoring",
      );
      void webhookDeliveryRepository.record({
        repoFullName,
        ref,
        status: "ignored",
        reason: `Push to '${pushedBranch}' — not tracking that branch (tracking: ${trackedBranches.join(", ")})`,
        githubDeliveryId,
      });
      res.status(200).json({
        success: true,
        message: `Push to '${pushedBranch}' ignored — not tracking that branch`,
      });
      return;
    }

    // All checks passed — trigger re-analysis for every matching project
    const triggeredProjectIds = toTrigger.map(({ repo }) => repo.projectId);
    logger.info(
      { repoOwner, repoName, branch: pushedBranch, projectIds: triggeredProjectIds },
      "GitHub webhook: push detected on tracked branch — triggering analysis",
    );

    // Record the accepted delivery
    void webhookDeliveryRepository.record({
      repoFullName,
      ref,
      status: "accepted",
      reason: `Push to '${pushedBranch}' — analysis triggered for ${triggeredProjectIds.length} project(s)`,
      githubDeliveryId,
    });

    // Acknowledge GitHub synchronously; run analyses in the background
    res.status(202).json({
      success: true,
      message: "Push received. Analysis triggered.",
      data: { projectIds: triggeredProjectIds },
    });

    // Run analyses in the background — GitHub does not wait for them.
    // Each project is checked against the persistent DB debounce guard so
    // that two rapid pushes arriving within DEBOUNCE_WINDOW_MS (default 5 s)
    // do not both enqueue a full analysis — even across process restarts or
    // multiple API-server instances.
    //
    // IMPORTANT: lastKnownSha is only advanced AFTER triggerAnalysis resolves
    // successfully.  If the trigger fails the SHA stays at its previous value
    // so the 30-minute poller will detect the new commit on its next cycle.
    for (const { repo } of toTrigger) {
      void (async () => {
        // DB-backed debounce check: survives restarts and is shared across
        // all API-server instances.
        const debounced = await webhookDebounceRepository.isDebounced(
          repo.projectId,
          DEBOUNCE_WINDOW_MS,
        );
        if (debounced) {
          logger.info(
            { projectId: repo.projectId, windowMs: DEBOUNCE_WINDOW_MS },
            "GitHub webhook: analysis trigger debounced — another push was processed within the debounce window",
          );
          // Even though analysis is skipped, always persist the latest SHA so:
          //   a) the 30-minute poller sees the correct baseline on its next
          //      cycle and doesn't mistake the debounced commit for "unseen", and
          //   b) a subsequent accepted push can compare against the right SHA.
          if (pushedSha && pushEventTime) {
            try {
              await repositoryRepository.advanceSyncInfo(repo.id, pushedSha, pushEventTime);
            } catch (err) {
              logger.warn(
                { err, repoId: repo.id },
                "GitHub webhook: debounced push — failed to persist lastKnownSha — poller will catch mismatch",
              );
            }
          }
          return;
        }

        // Persist the trigger timestamp BEFORE starting the async work so
        // a second delivery that arrives while analysis is in-flight is also
        // suppressed (both within this process and on other instances).
        await webhookDebounceRepository.markTriggered(repo.projectId);

        try {
          await intelligenceService.triggerAnalysis(repo.projectId);

          // Analysis successfully initiated — persist SHA so the poller skips it
          if (pushedSha && pushEventTime) {
            try {
              await repositoryRepository.advanceSyncInfo(repo.id, pushedSha, pushEventTime);
            } catch (err) {
              logger.warn(
                { err, repoId: repo.id },
                "GitHub webhook: analysis triggered but failed to persist lastKnownSha — poller may re-trigger",
              );
            }
          }
        } catch (err) {
          // Analysis trigger failed — SHA intentionally not updated so the
          // poller will retry within 30 minutes
          logger.error(
            { err, projectId: repo.projectId },
            "GitHub webhook: failed to trigger analysis — poller will retry within 30 min",
          );
        }
      })();
    }
  },
);

// ─── POST /api/v1/repositories/:id/webhook-secret ────────────────────────────

/**
 * Generates (or rotates) the webhook secret for the given repository.
 * Returns the plaintext secret once — store it securely.
 */
router.post("/repositories/:id/webhook-secret", async (req, res) => {
  try {
    const repo = await repositoryRepository.findById(req.params.id);
    if (!repo) {
      res.status(404).json({ success: false, error: "Repository not found" });
      return;
    }

    if (!repo.repoOwner || !repo.repoName) {
      res.status(400).json({
        success: false,
        error: "Repository must have an owner and name to configure a webhook secret.",
      });
      return;
    }

    // 32 random bytes → 64-char hex string — plenty of entropy
    const secret = crypto.randomBytes(32).toString("hex");

    // Rotate atomically for ALL links sharing the same GitHub owner/name so
    // that every project linked to this repo always has the same signing secret.
    // GitHub delivers one payload to one URL, so they must share a single secret.
    await repositoryRepository.updateWebhookSecretForRepo(repo.repoOwner, repo.repoName, secret);

    logger.info(
      { repoId: repo.id, repoOwner: repo.repoOwner, repoName: repo.repoName },
      "GitHub webhook secret generated/rotated for all links of this repo",
    );

    res.status(201).json({
      success: true,
      data: {
        repoId: repo.id,
        webhookSecret: secret,
        webhookUrl: `${req.protocol}://${req.get("host")}/api/v1/webhooks/github`,
      },
    });
  } catch (err) {
    logger.error({ err }, "Failed to generate webhook secret");
    res.status(500).json({ success: false, error: String(err) });
  }
});

// ─── GET /api/v1/repositories/:id/webhook-deliveries ─────────────────────────

/**
 * Returns the last 10 webhook deliveries for the given repository.
 * Uses the linked repo's owner+name to look up deliveries.
 */
router.get("/repositories/:id/webhook-deliveries", async (req, res) => {
  try {
    const repo = await repositoryRepository.findById(req.params.id);
    if (!repo) {
      res.status(404).json({ success: false, error: "Repository not found" });
      return;
    }

    if (!repo.repoOwner || !repo.repoName) {
      // No GitHub repo linked yet — return empty list gracefully
      res.status(200).json({ success: true, data: [] });
      return;
    }

    const repoFullName = `${repo.repoOwner}/${repo.repoName}`;
    const deliveries = await webhookDeliveryRepository.listByRepo(repoFullName, 10);

    res.status(200).json({ success: true, data: deliveries });
  } catch (err) {
    logger.error({ err }, "Failed to fetch webhook deliveries");
    res.status(500).json({ success: false, error: String(err) });
  }
});

export default router;
