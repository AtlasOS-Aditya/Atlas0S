/**
 * /api/v1/projects/:id/ai-engine routes
 *
 * GET  /context          — latest AI context
 * POST /context/build    — trigger context build (202)
 * GET  /context/status   — build status
 * GET  /decisions        — latest decisions with recommendations + explanations
 * POST /decisions/analyze — run decision pipeline (may use cached context)
 * GET  /recommendations  — all recommendations across all decision types
 * GET  /explanations     — all explanations across all decision types
 * GET  /history          — context version history + decision history
 */
import { Router } from "express";
import { aiEngineService } from "../../ai-engine/ai-engine-service";
import { projectService } from "../../services/project-service";

const router = Router({ mergeParams: true });

/** GET /context */
router.get("/context", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id);

    const ctx = await aiEngineService.getContext(id);
    if (!ctx) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "No AI context found. Trigger a build first." } });
      return;
    }
    res.json({ success: true, data: ctx });
  } catch (err) { next(err); }
});

/** POST /context/build */
router.post("/context/build", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id);
    const { intelligenceId } = (req.body ?? {}) as { intelligenceId?: string };

    const { contextId } = await aiEngineService.triggerBuild(id, intelligenceId);
    if (!contextId) {
      res.status(422).json({ success: false, error: { code: "NO_INTELLIGENCE", message: "No completed intelligence analysis found. Run intelligence analysis first." } });
      return;
    }
    res.status(202).json({ success: true, data: { contextId, projectId: id, message: "Context build started. Poll GET /context/status for results." } });
  } catch (err) { next(err); }
});

/** GET /context/status */
router.get("/context/status", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const status = await aiEngineService.getStatus(id);
    res.json({ success: true, data: status ?? { status: "none" } });
  } catch (err) { next(err); }
});

/** GET /decisions */
router.get("/decisions", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id);

    const rows = await aiEngineService.getDecisions(id);
    const decisions = rows.map(r => r.result);
    res.json({ success: true, data: decisions });
  } catch (err) { next(err); }
});

/** POST /decisions/analyze */
router.post("/decisions/analyze", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id);

    const result = await aiEngineService.analyze(id);
    if (!result) {
      res.status(422).json({ success: false, error: { code: "NO_CONTEXT", message: "No AI context available. Build context first." } });
      return;
    }
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

/** GET /recommendations */
router.get("/recommendations", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id);

    const rows = await aiEngineService.getDecisions(id);
    const allRecs = rows.flatMap(r => {
      const result = r.result as Record<string, unknown> | null;
      return (result?.["recommendations"] as unknown[] ?? []);
    });
    res.json({ success: true, data: allRecs });
  } catch (err) { next(err); }
});

/** GET /explanations */
router.get("/explanations", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id);

    const rows = await aiEngineService.getDecisions(id);
    const explanations = rows.map(r => {
      const result = r.result as Record<string, unknown> | null;
      return { decisionType: r.decisionType, explanation: result?.["explanation"] ?? null, confidence: r.confidence };
    });
    res.json({ success: true, data: explanations });
  } catch (err) { next(err); }
});

/** GET /history */
router.get("/history", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    await projectService.getProject(id);

    const [contextHistory, decisionHistory] = await Promise.all([
      aiEngineService.getHistory(id),
      aiEngineService.getDecisionHistory(id),
    ]);
    res.json({ success: true, data: { contextHistory, decisionHistory } });
  } catch (err) { next(err); }
});

export default router;
