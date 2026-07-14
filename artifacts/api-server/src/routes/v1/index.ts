import { Router } from "express";
import projectsRouter from "./projects";
import dashboardRouter from "./dashboard";
import platformRouter from "./platform";
import settingsRouter from "./settings";
import healthRouter from "../health";
import intelligenceRouter from "./intelligence";
import graphRouter from "./graph";
import aiEngineRouter from "./ai-engine";
import workflowsRouter from "./workflows";
import providersRouter from "./providers";
import deploymentRouter from "./deployment";
import { deploymentPlanRouter } from "./deployment-plan";

const router = Router();

router.use(healthRouter);
router.use("/projects", projectsRouter);
// Intelligence routes are nested under projects
router.use("/projects/:id/intelligence", intelligenceRouter);
// Knowledge Graph routes are nested under projects
router.use("/projects/:id/graph", graphRouter);
// AI Engine routes are nested under projects
router.use("/projects/:id/ai-engine", aiEngineRouter);
// Workflow routes
router.use("/", workflowsRouter);
// Provider Intelligence routes
router.use("/", providersRouter);
// Deployment Readiness routes (nested under projects)
router.use("/projects/:id", deploymentRouter);
// Deployment Planner routes (nested under projects)
router.use("/projects/:id", deploymentPlanRouter);
router.use("/dashboard", dashboardRouter);
router.use("/platform", platformRouter);
router.use("/settings", settingsRouter);

export default router;
