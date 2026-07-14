/**
 * /api/v1/dashboard routes
 */
import { Router } from "express";
import { dashboardService } from "../../services/dashboard-service";

const router = Router();

// Dashboard stats
router.get("/stats", async (_req, res, next) => {
  try {
    const stats = await dashboardService.getStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

// Recent activity
router.get("/activity", async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query["limit"] ?? 20)));
    const items = await dashboardService.getRecentActivity(limit);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

export default router;
