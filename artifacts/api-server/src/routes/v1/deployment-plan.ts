import { Router, Request, Response } from "express";
import { deploymentPlanService } from "../../deployment-planner/deployment-plan-service";
import { logger } from "../../lib/logger";

export const deploymentPlanRouter = Router({ mergeParams: true });

// ─── GET /projects/:id/deployment-plan ────────────────────────────────────────
// Returns the latest deployment plan for the project (or null if none)

deploymentPlanRouter.get("/deployment-plan", async (req: Request, res: Response) => {
  const { id: projectId } = req.params as { id: string };
  try {
    const plan = await deploymentPlanService.getLatestPlan(projectId);
    res.json({ success: true, data: plan });
    return;
  } catch (err) {
    logger.error({ err, projectId }, "Failed to get deployment plan");
    res.status(500).json({ success: false, error: "Failed to retrieve deployment plan" });
    return;
  }
});

// ─── POST /projects/:id/deployment-plan/generate ─────────────────────────────
// Generates a fresh deployment plan

deploymentPlanRouter.post("/deployment-plan/generate", async (req: Request, res: Response) => {
  const { id: projectId } = req.params as { id: string };
  try {
    const plan = await deploymentPlanService.generate(projectId);
    res.json({ success: true, data: plan });
    return;
  } catch (err) {
    logger.error({ err, projectId }, "Failed to generate deployment plan");
    res.status(500).json({ success: false, error: "Failed to generate deployment plan" });
    return;
  }
});

// ─── GET /projects/:id/deployment-plan/history ───────────────────────────────
// Returns the history of plans generated for the project

deploymentPlanRouter.get("/deployment-plan/history", async (req: Request, res: Response) => {
  const { id: projectId } = req.params as { id: string };
  try {
    const history = await deploymentPlanService.getHistory(projectId);
    const plans = await deploymentPlanService.listPlans(projectId);
    res.json({ success: true, data: { history, plans } });
    return;
  } catch (err) {
    logger.error({ err, projectId }, "Failed to get deployment plan history");
    res.status(500).json({ success: false, error: "Failed to retrieve deployment plan history" });
    return;
  }
});

// ─── GET /projects/:id/deployment-plan/smart-questions ───────────────────────
// M-012A.3 — Derives SmartQuestion[] from the StructuredDeploymentPlan.
// Read-only: no state created or modified. Must be before /:planId.

deploymentPlanRouter.get("/deployment-plan/smart-questions", async (req: Request, res: Response) => {
  const { id: projectId } = req.params as { id: string };
  try {
    const questions = await deploymentPlanService.getSmartQuestions(projectId);
    res.json({ success: true, data: questions });
    return;
  } catch (err) {
    logger.error({ err, projectId }, "Failed to derive smart questions");
    res.status(500).json({ success: false, error: "Failed to derive smart questions" });
    return;
  }
});

// ─── GET /projects/:id/deployment-plan/structured ────────────────────────────
// M-012A.1 — Derives a focused StructuredDeploymentPlan from existing analysis.
// Read-only: no state is created or modified. Must be declared before /:planId.

deploymentPlanRouter.get("/deployment-plan/structured", async (req: Request, res: Response) => {
  const { id: projectId } = req.params as { id: string };
  try {
    const plan = await deploymentPlanService.generateStructured(projectId);
    res.json({ success: true, data: plan });
    return;
  } catch (err) {
    logger.error({ err, projectId }, "Failed to generate structured deployment plan");
    res.status(500).json({ success: false, error: "Failed to generate structured deployment plan" });
    return;
  }
});

// ─── GET /projects/:id/deployment-plan/:planId ───────────────────────────────
// Returns a specific deployment plan by ID

deploymentPlanRouter.get("/deployment-plan/:planId", async (req: Request, res: Response) => {
  const { planId } = req.params as { planId: string };
  try {
    const plan = await deploymentPlanService.getPlanById(planId);
    if (!plan) {
      res.status(404).json({ success: false, error: "Deployment plan not found" });
      return;
    }
    res.json({ success: true, data: plan });
    return;
  } catch (err) {
    logger.error({ err, planId }, "Failed to get deployment plan by ID");
    res.status(500).json({ success: false, error: "Failed to retrieve deployment plan" });
    return;
  }
});

// ─── GET /projects/:id/deployment-plan/:planId/export ────────────────────────
// Exports a deployment plan as JSON or Markdown
// Query param: ?format=json|markdown  (default: markdown)

deploymentPlanRouter.get("/deployment-plan/:planId/export", async (req: Request, res: Response) => {
  const { planId } = req.params as { planId: string };
  const format = (req.query["format"] as string) === "json" ? "json" : "markdown";
  try {
    const { content, mimeType, filename } = await deploymentPlanService.exportPlan(planId, format);
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(content);
    return;
  } catch (err) {
    logger.error({ err, planId, format }, "Failed to export deployment plan");
    res.status(500).json({ success: false, error: "Failed to export deployment plan" });
    return;
  }
});
