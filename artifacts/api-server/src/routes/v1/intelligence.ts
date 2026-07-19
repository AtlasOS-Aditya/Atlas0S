/**
 * /api/v1/projects/:id/intelligence routes
 * GET  /api/v1/projects/:id/intelligence         — latest report
 * POST /api/v1/projects/:id/intelligence/analyze  — trigger analysis
 */
import { Router } from "express";
import { intelligenceService } from "../../intelligence/intelligence-service";
import { projectService } from "../../services/project-service";
import { NotFoundError } from "../../middleware/error-handler";
import { repositoryService } from "../../repository-connector/repository-service";

const router = Router({ mergeParams: true });

/**
 * GET /api/v1/projects/:id/intelligence
 * Returns the latest intelligence record (with embedded report when completed).
 */
router.get("/", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id); // 404 if not found

    const record = await intelligenceService.getLatest(id);
    if (!record) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "No intelligence report found. Run analysis first." },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        id: record.id,
        projectId: record.projectId,
        status: record.status,
        report: record.report ?? null,
        error: record.error ?? null,
        triggeredAt: record.triggeredAt,
        startedAt: record.startedAt ?? null,
        completedAt: record.completedAt ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/projects/:id/intelligence/analyze
 * Triggers a new analysis. Returns 202 with the analysis ID.
 */
router.post("/analyze", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id); // 404 if not found

    const { analysisId } = await intelligenceService.triggerAnalysis(id);
    res.status(202).json({
      success: true,
      data: {
        analysisId,
        projectId: id,
        status: "pending",
        message: "Analysis started. Poll GET /intelligence for results.",
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/projects/:id/intelligence/github-source
 * Returns the linked GitHub repository info for this project (if any).
 * Used by the frontend to show repo name/branch/last-synced badge.
 */
router.get("/github-source", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id); // 404 if not found

    const repos = await repositoryService.listForProject(id);
    const githubRepo = repos.find(r => r.source === "github" && r.repoOwner && r.repoName);

    if (!githubRepo) {
      res.json({ success: true, data: { linked: false } });
      return;
    }

    res.json({
      success: true,
      data: {
        linked: true,
        repoId: githubRepo.id,
        owner: githubRepo.repoOwner,
        name: githubRepo.repoName,
        branch: githubRepo.branch ?? githubRepo.defaultBranch ?? "main",
        repoUrl: githubRepo.repoUrl,
        lastKnownSha: githubRepo.lastKnownSha,
        lastSyncedAt: githubRepo.lastSyncedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
