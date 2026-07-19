/**
 * GitHub Sync Poller
 *
 * Every 30 minutes, checks the HEAD SHA of each project's linked GitHub branch.
 * If the SHA has changed since the last known SHA, a new intelligence analysis
 * is triggered automatically so the report stays fresh.
 */
import { logger } from "../lib/logger";
import { repositoryRepository } from "../repository-connector/repository-repository";
import { credentialRepository } from "../credential-vault/credential-repository";
import { getBranchSha } from "../repository-connector/github-client";
import { intelligenceService } from "./intelligence-service";

const POLL_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

async function pollOnce(): Promise<void> {
  logger.debug("GitHub sync poller: starting poll cycle");

  // Load all GitHub credentials once
  const allCredentials = await credentialRepository.list();
  const githubCred = allCredentials.find(c => c.provider === "github");
  if (!githubCred) {
    logger.debug("GitHub sync poller: no GitHub credential found, skipping");
    return;
  }

  const token = await credentialRepository.getDecryptedValue(githubCred.id);
  if (!token) {
    logger.warn("GitHub sync poller: credential decryption returned empty token");
    return;
  }

  // Fetch all connected GitHub repositories
  const allRepos = await repositoryRepository.list();
  const githubRepos = allRepos.filter(
    r => r.source === "github" && r.repoOwner && r.repoName,
  );

  if (githubRepos.length === 0) {
    logger.debug("GitHub sync poller: no linked GitHub repositories");
    return;
  }

  logger.info({ count: githubRepos.length }, "GitHub sync poller: checking repos");

  await Promise.all(
    githubRepos.map(async repo => {
      try {
        const branch = repo.branch ?? repo.defaultBranch ?? "main";
        const currentSha = await getBranchSha(token, repo.repoOwner!, repo.repoName!, branch);

        if (!currentSha) {
          logger.warn({ repoId: repo.id }, "GitHub sync poller: could not fetch SHA, skipping");
          return;
        }

        if (repo.lastKnownSha === currentSha) {
          logger.debug({ repoId: repo.id, sha: currentSha }, "GitHub sync poller: no change");
          return;
        }

        logger.info(
          { repoId: repo.id, projectId: repo.projectId, oldSha: repo.lastKnownSha, newSha: currentSha },
          "GitHub sync poller: new commits detected — triggering re-analysis",
        );

        // Update the stored SHA first to prevent duplicate triggers on concurrent polls
        await repositoryRepository.updateSyncInfo(repo.id, currentSha, new Date());

        // Trigger a fresh analysis
        await intelligenceService.triggerAnalysis(repo.projectId);
      } catch (err) {
        logger.error({ err, repoId: repo.id }, "GitHub sync poller: error checking repo");
      }
    }),
  );
}

let _timer: ReturnType<typeof setInterval> | null = null;

/** Start the background polling loop. Safe to call multiple times (idempotent). */
export function startGitHubSyncPoller(): void {
  if (_timer) return;

  // Run an initial poll shortly after startup (5 s delay to let DB settle)
  setTimeout(() => {
    pollOnce().catch(err => logger.error({ err }, "GitHub sync poller: initial poll failed"));
  }, 5_000);

  _timer = setInterval(() => {
    pollOnce().catch(err => logger.error({ err }, "GitHub sync poller: poll failed"));
  }, POLL_INTERVAL_MS);

  // Don't keep the Node.js process alive solely for polling
  if (_timer.unref) _timer.unref();

  logger.info({ intervalMs: POLL_INTERVAL_MS }, "GitHub sync poller started");
}

/** Stop the poller (used in tests / graceful shutdown). */
export function stopGitHubSyncPoller(): void {
  if (_timer) {
    clearInterval(_timer);
    _timer = null;
  }
}
