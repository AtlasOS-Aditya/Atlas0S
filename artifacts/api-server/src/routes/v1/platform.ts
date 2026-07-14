/**
 * /api/v1/platform routes
 */
import { Router } from "express";
import { dashboardService } from "../../services/dashboard-service";

const router = Router();

// Platform status
router.get("/status", (_req, res) => {
  res.json(dashboardService.getPlatformStatus());
});

export default router;
