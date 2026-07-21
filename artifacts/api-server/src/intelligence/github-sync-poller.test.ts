/**
 * GitHub Sync Poller — unit tests
 *
 * Validates that:
 *  1. The poller skips triggering analysis when lastKnownSha === currentSha
 *  2. The poller triggers analysis and calls updateSyncInfo when the SHA changes
 *  3. The poller does nothing when no GitHub credential is found
 *  4. The poller does nothing when no GitHub repos are linked
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ─── Hoisted mocks (vi.mock factory is hoisted above top-level declarations) ──

const {
  listRepos,
  updateSyncInfo,
  listCredentials,
  getDecryptedValue,
  getBranchSha,
  triggerAnalysis,
} = vi.hoisted(() => ({
  listRepos: vi.fn(),
  updateSyncInfo: vi.fn().mockResolvedValue(undefined),
  listCredentials: vi.fn(),
  getDecryptedValue: vi.fn(),
  getBranchSha: vi.fn(),
  triggerAnalysis: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../repository-connector/repository-repository", () => ({
  repositoryRepository: { list: listRepos, updateSyncInfo },
}));

vi.mock("../credential-vault/credential-repository", () => ({
  credentialRepository: { list: listCredentials, getDecryptedValue },
}));

vi.mock("../repository-connector/github-client", () => ({
  getBranchSha,
}));

vi.mock("./intelligence-service", () => ({
  intelligenceService: { triggerAnalysis },
}));

vi.mock("../lib/logger", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// ─── Import subject under test after mocks are in place ──────────────────────

import {
  startGitHubSyncPoller,
  stopGitHubSyncPoller,
} from "./github-sync-poller";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeGitHubCred(id = "cred-1") {
  return { id, provider: "github" };
}

function makeRepo(opts: {
  id?: string;
  projectId?: string;
  lastKnownSha?: string | null;
}) {
  return {
    id: opts.id ?? "repo-1",
    projectId: opts.projectId ?? "proj-1",
    source: "github",
    repoOwner: "acme",
    repoName: "my-repo",
    branch: "main",
    defaultBranch: "main",
    lastKnownSha: opts.lastKnownSha ?? null,
    status: "connected",
  };
}

/**
 * Run exactly one poll cycle by starting the poller (which schedules an
 * initial poll after 5 s via setTimeout) and advancing fake timers just past
 * that delay.  We do NOT use runAllTimersAsync because that would also trigger
 * the 30-minute setInterval repeatedly, causing an infinite-loop abort.
 */
async function runOnePollCycle() {
  vi.useFakeTimers();
  startGitHubSyncPoller();
  // Advance 6 seconds — enough to fire the initial 5 s setTimeout, but not
  // the 30-minute interval.  runAllTicks flushes any queued microtasks.
  await vi.advanceTimersByTimeAsync(6_000);
  stopGitHubSyncPoller();
  vi.useRealTimers();
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("GitHub Sync Poller", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Ensure the poller is stopped before each test so idempotency guard
    // in startGitHubSyncPoller doesn't short-circuit the test.
    stopGitHubSyncPoller();
  });

  afterEach(() => {
    stopGitHubSyncPoller();
    vi.useRealTimers();
  });

  // ── No-op paths ─────────────────────────────────────────────────────────────

  it("skips everything when no GitHub credential is present", async () => {
    listCredentials.mockResolvedValue([]);

    await runOnePollCycle();

    expect(getBranchSha).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
    expect(updateSyncInfo).not.toHaveBeenCalled();
  });

  it("skips everything when no linked GitHub repos exist", async () => {
    listCredentials.mockResolvedValue([makeGitHubCred()]);
    getDecryptedValue.mockResolvedValue("ghp_token");
    listRepos.mockResolvedValue([]);

    await runOnePollCycle();

    expect(getBranchSha).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
    expect(updateSyncInfo).not.toHaveBeenCalled();
  });

  // ── SHA unchanged — no-op ────────────────────────────────────────────────────

  it("does NOT trigger analysis when lastKnownSha equals the current HEAD SHA", async () => {
    const SHA = "abc123abc123abc123abc123abc123abc123abc1";

    listCredentials.mockResolvedValue([makeGitHubCred()]);
    getDecryptedValue.mockResolvedValue("ghp_token");
    listRepos.mockResolvedValue([makeRepo({ lastKnownSha: SHA })]);
    getBranchSha.mockResolvedValue(SHA); // same — no change

    await runOnePollCycle();

    expect(getBranchSha).toHaveBeenCalledOnce();
    expect(triggerAnalysis).not.toHaveBeenCalled();
    expect(updateSyncInfo).not.toHaveBeenCalled();
  });

  // ── SHA changed — trigger ────────────────────────────────────────────────────

  it("triggers analysis and updates SHA when the HEAD SHA has changed", async () => {
    const OLD_SHA = "old000000000000000000000000000000000000";
    const NEW_SHA = "new111111111111111111111111111111111111";

    listCredentials.mockResolvedValue([makeGitHubCred()]);
    getDecryptedValue.mockResolvedValue("ghp_token");
    listRepos.mockResolvedValue([makeRepo({ lastKnownSha: OLD_SHA })]);
    getBranchSha.mockResolvedValue(NEW_SHA);

    await runOnePollCycle();

    expect(triggerAnalysis).toHaveBeenCalledOnce();
    expect(triggerAnalysis).toHaveBeenCalledWith("proj-1");
    expect(updateSyncInfo).toHaveBeenCalledOnce();
    expect(updateSyncInfo).toHaveBeenCalledWith("repo-1", NEW_SHA, expect.any(Date));
  });

  it("triggers analysis when lastKnownSha is null (first sync)", async () => {
    const NEW_SHA = "firstsha1111111111111111111111111111111";

    listCredentials.mockResolvedValue([makeGitHubCred()]);
    getDecryptedValue.mockResolvedValue("ghp_token");
    listRepos.mockResolvedValue([makeRepo({ lastKnownSha: null })]);
    getBranchSha.mockResolvedValue(NEW_SHA);

    await runOnePollCycle();

    expect(triggerAnalysis).toHaveBeenCalledOnce();
    expect(updateSyncInfo).toHaveBeenCalledOnce();
    expect(updateSyncInfo).toHaveBeenCalledWith("repo-1", NEW_SHA, expect.any(Date));
  });

  // ── Credential decryption failure ────────────────────────────────────────────

  it("skips the poll cycle when credential decryption returns empty", async () => {
    listCredentials.mockResolvedValue([makeGitHubCred()]);
    getDecryptedValue.mockResolvedValue("");

    await runOnePollCycle();

    expect(getBranchSha).not.toHaveBeenCalled();
    expect(triggerAnalysis).not.toHaveBeenCalled();
  });

  // ── getBranchSha returns null ────────────────────────────────────────────────

  it("skips the repo when getBranchSha returns null", async () => {
    listCredentials.mockResolvedValue([makeGitHubCred()]);
    getDecryptedValue.mockResolvedValue("ghp_token");
    listRepos.mockResolvedValue([makeRepo({ lastKnownSha: null })]);
    getBranchSha.mockResolvedValue(null);

    await runOnePollCycle();

    expect(triggerAnalysis).not.toHaveBeenCalled();
    expect(updateSyncInfo).not.toHaveBeenCalled();
  });

  // ── Multiple repos ────────────────────────────────────────────────────────────

  it("skips repos whose SHA is unchanged and only triggers for the changed one", async () => {
    const SHA_A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const SHA_B_OLD = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const SHA_B_NEW = "cccccccccccccccccccccccccccccccccccccccc";

    const repoA = makeRepo({ id: "repo-a", projectId: "proj-a", lastKnownSha: SHA_A });
    const repoB = makeRepo({ id: "repo-b", projectId: "proj-b", lastKnownSha: SHA_B_OLD });

    listCredentials.mockResolvedValue([makeGitHubCred()]);
    getDecryptedValue.mockResolvedValue("ghp_token");
    listRepos.mockResolvedValue([repoA, repoB]);

    getBranchSha
      .mockResolvedValueOnce(SHA_A)      // repoA — no change
      .mockResolvedValueOnce(SHA_B_NEW); // repoB — changed

    await runOnePollCycle();

    expect(triggerAnalysis).toHaveBeenCalledOnce();
    expect(triggerAnalysis).toHaveBeenCalledWith("proj-b");
    expect(updateSyncInfo).toHaveBeenCalledOnce();
    expect(updateSyncInfo).toHaveBeenCalledWith("repo-b", SHA_B_NEW, expect.any(Date));
  });
});
