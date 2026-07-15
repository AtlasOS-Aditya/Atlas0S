/**
 * Unit tests for orphan deployment recovery — C-002
 *
 * All tests use an injected in-memory repository stub so no database
 * connection is required. The clock is controlled via the `now` parameter.
 */
import { describe, it, expect, vi } from "vitest";
import {
  recoverOrphanedRuns,
  ORPHAN_THRESHOLD_MS,
  ORPHAN_ERROR_MESSAGE,
} from "./orphan-recovery";
import type { DeploymentRun } from "./types";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const NOW = new Date("2026-07-15T12:00:00.000Z");

function makeRun(id: string, status: DeploymentRun["status"] = "deploying_frontend"): DeploymentRun {
  return {
    id,
    projectId: "proj_001",
    planId:    null,
    status,
    triggeredAt:  "2026-07-15T00:00:00.000Z",
    completedAt:  null,
    updatedAt:    "2026-07-15T00:00:00.000Z",
    errorMessage: null,
    frontendUrl:  null,
    backendUrl:   null,
    databaseUrl:  null,
    frontendProvider: null,
    backendProvider:  null,
    databaseProvider: null,
    metadata: null,
  };
}

/** Build a minimal stub repository that returns the given orphaned runs. */
function makeRepo(orphans: DeploymentRun[] = []) {
  return {
    findOrphaned: vi.fn().mockResolvedValue(orphans),
    setStatus:    vi.fn().mockResolvedValue(undefined),
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("recoverOrphanedRuns", () => {

  // ── Constants ───────────────────────────────────────────────────────────────

  it("ORPHAN_THRESHOLD_MS is exactly 15 minutes (900 000 ms)", () => {
    expect(ORPHAN_THRESHOLD_MS).toBe(15 * 60 * 1000);
  });

  it("ORPHAN_ERROR_MESSAGE mentions the restart cause", () => {
    expect(ORPHAN_ERROR_MESSAGE.toLowerCase()).toContain("restart");
  });

  it("ORPHAN_ERROR_MESSAGE tells the user to retry", () => {
    expect(ORPHAN_ERROR_MESSAGE.toLowerCase()).toContain("retry");
  });

  // ── No orphaned runs ────────────────────────────────────────────────────────

  it("returns 0 when no orphaned runs exist", async () => {
    const repo = makeRepo([]);
    expect(await recoverOrphanedRuns(repo, NOW)).toBe(0);
  });

  it("does not call setStatus when there are no orphaned runs", async () => {
    const repo = makeRepo([]);
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus).not.toHaveBeenCalled();
  });

  it("passes the correct cutoff date (now − 15 min) to findOrphaned", async () => {
    const repo = makeRepo([]);
    await recoverOrphanedRuns(repo, NOW);
    const expectedCutoff = new Date(NOW.getTime() - ORPHAN_THRESHOLD_MS);
    expect(repo.findOrphaned).toHaveBeenCalledWith(expectedCutoff);
  });

  // ── One orphaned run ────────────────────────────────────────────────────────

  it("returns 1 when one orphaned run is recovered", async () => {
    const repo = makeRepo([makeRun("run_001")]);
    expect(await recoverOrphanedRuns(repo, NOW)).toBe(1);
  });

  it("calls setStatus with the correct arguments for one orphaned run", async () => {
    const repo = makeRepo([makeRun("run_001")]);
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus).toHaveBeenCalledOnce();
    expect(repo.setStatus).toHaveBeenCalledWith("run_001", "failed", {
      errorMessage: ORPHAN_ERROR_MESSAGE,
      completedAt:  NOW,
    });
  });

  it("uses status 'failed' for every recovered run", async () => {
    const repo = makeRepo([makeRun("run_001", "preparing")]);
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus.mock.calls[0][1]).toBe("failed");
  });

  it("uses the exact ORPHAN_ERROR_MESSAGE string", async () => {
    const repo = makeRepo([makeRun("run_001", "connecting_database")]);
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus.mock.calls[0][2].errorMessage).toBe(ORPHAN_ERROR_MESSAGE);
  });

  it("sets completedAt to the 'now' reference time", async () => {
    const repo = makeRepo([makeRun("run_001")]);
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus.mock.calls[0][2].completedAt).toBe(NOW);
  });

  // ── Multiple orphaned runs ──────────────────────────────────────────────────

  it("returns the count of all successfully recovered runs", async () => {
    const runs = [makeRun("run_001"), makeRun("run_002"), makeRun("run_003")];
    const repo = makeRepo(runs);
    expect(await recoverOrphanedRuns(repo, NOW)).toBe(3);
  });

  it("calls setStatus once per orphaned run", async () => {
    const runs = [makeRun("run_001"), makeRun("run_002"), makeRun("run_003")];
    const repo = makeRepo(runs);
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus).toHaveBeenCalledTimes(3);
  });

  it("recovers runs across all four non-terminal in-progress statuses", async () => {
    const runs = [
      makeRun("r1", "preparing"),
      makeRun("r2", "deploying_frontend"),
      makeRun("r3", "deploying_backend"),
      makeRun("r4", "connecting_database"),
    ];
    const repo = makeRepo(runs);
    const count = await recoverOrphanedRuns(repo, NOW);
    expect(count).toBe(4);
    const calledIds = repo.setStatus.mock.calls.map((c: unknown[]) => c[0]);
    expect(calledIds).toEqual(["r1", "r2", "r3", "r4"]);
  });

  it("passes the standard message and completedAt to every run in a batch", async () => {
    const runs = [makeRun("run_001"), makeRun("run_002")];
    const repo = makeRepo(runs);
    await recoverOrphanedRuns(repo, NOW);
    for (const call of repo.setStatus.mock.calls) {
      expect(call[2].errorMessage).toBe(ORPHAN_ERROR_MESSAGE);
      expect(call[2].completedAt).toBe(NOW);
    }
  });

  // ── Recent deployments not modified ────────────────────────────────────────
  // The cutoff filtering is the repository's responsibility. The recovery
  // function trusts the repository's WHERE clause: if findOrphaned returns an
  // empty list, setStatus is never invoked.

  it("does not modify runs that the repository excludes (recent runs)", async () => {
    // Simulate the repository correctly filtering out a run updated 5 min ago
    const repo = makeRepo([]); // recent run excluded by repository
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus).not.toHaveBeenCalled();
  });

  // ── Completed and other terminal statuses ignored ───────────────────────────
  // Terminal statuses (completed, failed, cancelled, queued) are excluded by
  // the repository's IN clause. Validate the recovery function only acts on
  // what the repository returns.

  it("does not call setStatus when repository returns no completed runs", async () => {
    const repo = makeRepo([]); // completed runs excluded by repository
    await recoverOrphanedRuns(repo, NOW);
    expect(repo.setStatus).not.toHaveBeenCalled();
  });

  // ── Partial failure resilience ──────────────────────────────────────────────

  it("continues recovering remaining runs when one setStatus call throws", async () => {
    const runs = [makeRun("run_001"), makeRun("run_002"), makeRun("run_003")];
    const repo = {
      findOrphaned: vi.fn().mockResolvedValue(runs),
      setStatus: vi
        .fn()
        .mockRejectedValueOnce(new Error("DB timeout"))   // run_001 fails
        .mockResolvedValueOnce(undefined)                  // run_002 succeeds
        .mockResolvedValueOnce(undefined),                 // run_003 succeeds
    };
    const count = await recoverOrphanedRuns(repo, NOW);
    expect(count).toBe(2);                    // only successful updates counted
    expect(repo.setStatus).toHaveBeenCalledTimes(3); // all three attempted
  });

  it("returns 0 when all setStatus calls throw", async () => {
    const runs = [makeRun("run_001"), makeRun("run_002")];
    const repo = {
      findOrphaned: vi.fn().mockResolvedValue(runs),
      setStatus:    vi.fn().mockRejectedValue(new Error("DB unavailable")),
    };
    expect(await recoverOrphanedRuns(repo, NOW)).toBe(0);
  });

  // ── findOrphaned query failure ──────────────────────────────────────────────

  it("returns 0 and does not throw when findOrphaned rejects", async () => {
    const repo = {
      findOrphaned: vi.fn().mockRejectedValue(new Error("connection refused")),
      setStatus:    vi.fn(),
    };
    await expect(recoverOrphanedRuns(repo, NOW)).resolves.toBe(0);
    expect(repo.setStatus).not.toHaveBeenCalled();
  });

  it("is non-fatal — a DB error during recovery does not propagate", async () => {
    const repo = {
      findOrphaned: vi.fn().mockRejectedValue(new Error("fatal DB error")),
      setStatus:    vi.fn(),
    };
    await expect(recoverOrphanedRuns(repo, NOW)).resolves.not.toThrow();
  });
});
