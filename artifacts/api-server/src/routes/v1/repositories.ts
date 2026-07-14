import { Router } from "express";
import { repositoryService } from "../../repository-connector/repository-service";

const router = Router();

// GET /api/v1/repositories — list all repositories
router.get("/", async (_req, res) => {
  try {
    const list = await repositoryService.list();
    res.json({ success: true, data: list });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// GET /api/v1/repositories/list — alias
router.get("/list", async (_req, res) => {
  try {
    const list = await repositoryService.list();
    res.json({ success: true, data: list });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// POST /api/v1/repositories/connect — connect a repository (ZIP or GitHub)
router.post("/connect", async (req, res) => {
  try {
    const body = req.body as {
      projectId?: string;
      source?: string;
      credentialId?: string;
      repoOwner?: string;
      repoName?: string;
      branch?: string;
      // For direct connect (already have metadata)
      repoUrl?: string;
      defaultBranch?: string;
      description?: string;
      isPrivate?: boolean;
    };

    if (!body.projectId) {
      res.status(400).json({ success: false, error: "projectId is required" });
      return;
    }
    if (!body.source || !["zip", "github"].includes(body.source)) {
      res.status(400).json({ success: false, error: "source must be 'zip' or 'github'" });
      return;
    }

    let repo;
    if (body.source === "github" && body.credentialId && body.repoOwner && body.repoName) {
      // Fetch metadata from GitHub and connect
      repo = await repositoryService.connectFromGitHub(
        body.projectId,
        body.credentialId,
        body.repoOwner,
        body.repoName,
        body.branch,
      );
    } else {
      // Connect with provided metadata (ZIP or pre-filled GitHub)
      repo = await repositoryService.connect({
        projectId: body.projectId,
        source: body.source as "zip" | "github",
        repoOwner: body.repoOwner,
        repoName: body.repoName,
        repoUrl: body.repoUrl,
        branch: body.branch,
        defaultBranch: body.defaultBranch,
        description: body.description,
        isPrivate: body.isPrivate,
      });
    }

    res.status(201).json({ success: true, data: repo });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// GET /api/v1/repositories/browse — browse GitHub repos via stored credential
router.get("/browse", async (req, res) => {
  try {
    const { credentialId, page, perPage, q } = req.query as Record<string, string | undefined>;
    if (!credentialId) {
      res.status(400).json({ success: false, error: "credentialId is required" });
      return;
    }
    const result = await repositoryService.browseGitHub(
      credentialId,
      page ? parseInt(page, 10) : 1,
      perPage ? parseInt(perPage, 10) : 30,
      q,
    );
    res.json({ success: true, data: result });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// GET /api/v1/repositories/branches — list branches for a repo
router.get("/branches", async (req, res) => {
  try {
    const { credentialId, owner, repo } = req.query as Record<string, string | undefined>;
    if (!credentialId || !owner || !repo) {
      res.status(400).json({ success: false, error: "credentialId, owner, and repo are required" });
      return;
    }
    const branches = await repositoryService.listBranches(credentialId, owner, repo);
    res.json({ success: true, data: branches });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// GET /api/v1/repositories/:id
router.get("/:id", async (req, res) => {
  try {
    const repo = await repositoryService.get(req.params.id);
    if (!repo) {
      res.status(404).json({ success: false, error: "Repository not found" });
      return;
    }
    res.json({ success: true, data: repo });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// PATCH /api/v1/repositories/:id/branch
router.patch("/:id/branch", async (req, res) => {
  try {
    const { branch } = req.body as { branch?: string };
    if (!branch) {
      res.status(400).json({ success: false, error: "branch is required" });
      return;
    }
    const updated = await repositoryService.updateBranch(req.params.id, branch);
    if (!updated) {
      res.status(404).json({ success: false, error: "Repository not found" });
      return;
    }
    res.json({ success: true, data: updated });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// DELETE /api/v1/repositories/:id
router.delete("/:id", async (req, res) => {
  try {
    const deleted = await repositoryService.disconnect(req.params.id);
    if (!deleted) {
      res.status(404).json({ success: false, error: "Repository not found" });
      return;
    }
    res.json({ success: true, message: "Repository disconnected" });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

export default router;
