import { Router } from "express";
import projectsRouter from "./projects";
import dashboardRouter from "./dashboard";
import platformRouter from "./platform";
import settingsRouter from "./settings";

const router = Router();

router.use("/projects", projectsRouter);
router.use("/dashboard", dashboardRouter);
router.use("/platform", platformRouter);
router.use("/settings", settingsRouter);

export default router;
