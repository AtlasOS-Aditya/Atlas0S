import { Router } from "express";
import projectsRouter from "./projects";
import dashboardRouter from "./dashboard";
import platformRouter from "./platform";
import settingsRouter from "./settings";
import healthRouter from "../health";

const router = Router();

router.use(healthRouter);
router.use("/projects", projectsRouter);
router.use("/dashboard", dashboardRouter);
router.use("/platform", platformRouter);
router.use("/settings", settingsRouter);

export default router;
