/**
 * Atlas OS — Health Routes
 *
 * /api/healthz           — quick liveness (process up, memory ok)
 * /api/v1/health         — full health registry (all checks)
 * /api/v1/health/live    — liveness checks only
 * /api/v1/health/ready   — readiness + dependency checks
 */
import { Router, type IRouter } from "express";
import { healthRegistry } from "../core/health/health-registry";

const router: IRouter = Router();

// ─── Quick liveness (un-versioned) ───────────────────────────────────────────

router.get("/healthz", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ─── Full health (all registered checks) ─────────────────────────────────────

router.get("/health", async (_req, res) => {
  const result = await healthRegistry.checkAll();
  const httpStatus = result.status === "unhealthy" ? 503 : 200;
  res.status(httpStatus).json(result);
});

// ─── Liveness only ───────────────────────────────────────────────────────────

router.get("/health/live", async (_req, res) => {
  const result = await healthRegistry.checkCategory("liveness");
  const httpStatus = result.status === "unhealthy" ? 503 : 200;
  res.status(httpStatus).json(result);
});

// ─── Readiness + dependency checks ───────────────────────────────────────────

router.get("/health/ready", async (_req, res) => {
  const [readiness, dependency] = await Promise.all([
    healthRegistry.checkCategory("readiness"),
    healthRegistry.checkCategory("dependency"),
  ]);

  const checks = [...readiness.checks, ...dependency.checks];
  const status = checks.some((c) => c.status === "unhealthy")
    ? "unhealthy"
    : checks.some((c) => c.status === "degraded")
    ? "degraded"
    : "healthy";

  res.status(status === "unhealthy" ? 503 : 200).json({
    status,
    timestamp: new Date().toISOString(),
    checks,
    durationMs: readiness.durationMs + dependency.durationMs,
  });
});

export default router;
