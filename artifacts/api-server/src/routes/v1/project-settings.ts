import { Router } from "express";
import { projectSettingsRepository } from "../../repository-connector/project-settings-repository";
import { repositoryRepository } from "../../repository-connector/repository-repository";

const router = Router({ mergeParams: true });

// GET /api/v1/projects/:id/settings
router.get("/", async (req: import("express").Request<{ id: string }>, res) => {
  try {
    const projectId = req.params.id;
    const settings = await projectSettingsRepository.getByProject(projectId);
    // Also include current linked repository details
    let repository = null;
    if (settings?.repositoryId) {
      repository = await repositoryRepository.findById(settings.repositoryId);
    }
    res.json({ success: true, data: { settings, repository } });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// PUT /api/v1/projects/:id/settings
router.put("/", async (req: import("express").Request<{ id: string }>, res) => {
  try {
    const projectId = req.params.id;
    const { repositoryId, branch, deploymentTarget, credentialId } =
      req.body as {
        repositoryId?: string | null;
        branch?: string | null;
        deploymentTarget?: string | null;
        credentialId?: string | null;
      };

    const settings = await projectSettingsRepository.upsert(projectId, {
      repositoryId,
      branch,
      deploymentTarget,
      credentialId,
    });

    let repository = null;
    if (settings.repositoryId) {
      repository = await repositoryRepository.findById(settings.repositoryId);
    }

    res.json({ success: true, data: { settings, repository } });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

export default router;
