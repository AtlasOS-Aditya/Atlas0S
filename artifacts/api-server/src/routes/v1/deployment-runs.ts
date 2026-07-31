import { Router, Request, Response } from "express";
import { deploymentService } from "../../deployment-engine/deployment-service";
import { logger } from "../../lib/logger";
import type { DeploymentPayloadInput } from "../../deployment-engine/types";

const router = Router();

// ─── POST /deployments/start ──────────────────────────────────────────────────

router.post("/start", async (req: Request, res: Response) => {
  const { projectId, planId, payload, steps } = req.body as {
    projectId?: string;
    planId?: string;
    payload?: DeploymentPayloadInput;
    steps?: Array<"frontend" | "backend" | "database">;
  };
  if (!projectId?.trim()) {
    res.status(400).json({ success: false, error: "projectId is required" });
    return;
  }
  // Validate steps allowlist when provided
  if (steps !== undefined) {
    if (!Array.isArray(steps) || steps.some((s) => !["frontend", "backend", "database"].includes(s))) {
      res.status(400).json({ success: false, error: "steps must be an array of 'frontend', 'backend', and/or 'database'" });
      return;
    }
    if (steps.length === 0) {
      res.status(400).json({ success: false, error: "steps must not be empty" });
      return;
    }
  }
  try {
    const run = await deploymentService.start({
      projectId: projectId.trim(),
      planId: planId ?? null,
      payload: payload ?? undefined,
      steps: steps ?? undefined,
    });
    res.status(201).json({ success: true, data: run });
  } catch (err) {
    logger.error({ err, projectId }, "Failed to start deployment");
    res.status(500).json({ success: false, error: "Failed to start deployment" });
  }
});

// ─── GET /deployments ─────────────────────────────────────────────────────────

router.get("/", async (req: Request, res: Response) => {
  const { projectId } = req.query as { projectId?: string };
  try {
    const runs = projectId
      ? await deploymentService.listByProject(projectId)
      : await deploymentService.listAll();
    res.json({ success: true, data: runs });
  } catch (err) {
    logger.error({ err }, "Failed to list deployments");
    res.status(500).json({ success: false, error: "Failed to list deployments" });
  }
});

// ─── GET /deployments/:id ─────────────────────────────────────────────────────

router.get("/:id", async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  try {
    const run = await deploymentService.getById(id);
    if (!run) {
      res.status(404).json({ success: false, error: "Deployment not found" });
      return;
    }
    res.json({ success: true, data: run });
  } catch (err) {
    logger.error({ err, id }, "Failed to get deployment");
    res.status(500).json({ success: false, error: "Failed to retrieve deployment" });
  }
});

// ─── GET /deployments/:id/logs ────────────────────────────────────────────────

router.get("/:id/logs", async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  try {
    const logs = await deploymentService.getLogs(id);
    res.json({ success: true, data: logs });
  } catch (err) {
    logger.error({ err, id }, "Failed to get deployment logs");
    res.status(500).json({ success: false, error: "Failed to retrieve deployment logs" });
  }
});

// ─── POST /deployments/:id/cancel ────────────────────────────────────────────

router.post("/:id/cancel", async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  try {
    const run = await deploymentService.cancel(id);
    if (!run) {
      res.status(404).json({ success: false, error: "Deployment not found" });
      return;
    }
    res.json({ success: true, data: run });
  } catch (err) {
    logger.error({ err, id }, "Failed to cancel deployment");
    res.status(500).json({ success: false, error: "Failed to cancel deployment" });
  }
});

// ─── POST /deployments/:id/retry ─────────────────────────────────────────────

router.post("/:id/retry", async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  try {
    const run = await deploymentService.retry(id);
    if (!run) {
      res.status(404).json({ success: false, error: "Deployment not found" });
      return;
    }
    res.status(201).json({ success: true, data: run });
  } catch (err) {
    logger.error({ err, id }, "Failed to retry deployment");
    res.status(500).json({ success: false, error: "Failed to retry deployment" });
  }
});

export default router;
