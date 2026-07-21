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
import credentialsRouter from "./credentials";
import deploymentRunsRouter from "./deployment-runs";
import repositoriesRouter from "./repositories";
import projectSettingsRouter from "./project-settings";
import webhooksRouter from "./webhooks";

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
// M11: Deployment Runs
router.use("/deployments", deploymentRunsRouter);
// M10: Credential Vault
router.use("/credentials", credentialsRouter);
// M10: Repository Connector
router.use("/repositories", repositoriesRouter);
// M10: Project Settings (nested under projects)
router.use("/projects/:id/settings", projectSettingsRouter);
// Task 5: GitHub Webhook receiver + webhook-secret management
router.use("/", webhooksRouter);
router.use("/dashboard", dashboardRouter);
router.use("/platform", platformRouter);
router.use("/settings", settingsRouter);

export default router;
