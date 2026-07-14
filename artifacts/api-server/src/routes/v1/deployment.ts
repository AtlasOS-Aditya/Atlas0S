/**
 * Deployment Readiness Routes
 *
 * All routes are nested under /projects/:id/
 *
 * GET  /projects/:id/readiness             — run or get readiness analysis
 * GET  /projects/:id/readiness/checklist   — get flat checklist
 * GET  /projects/:id/questions             — get all questions
 * POST /projects/:id/questions/:qid/answer — answer a question
 * GET  /projects/:id/deployment-summary    — get deployment summary
 */
import { Router } from "express";
import { deploymentReadinessService as svc } from "../../deployment-readiness/deployment-readiness-service";

const router = Router({ mergeParams: true });

// ─── Readiness ────────────────────────────────────────────────────────────────

router.get("/readiness", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const result = await svc.analyze(id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

router.get("/readiness/checklist", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const checklist = await svc.getChecklist(id);
    res.json({ success: true, data: checklist, meta: { total: checklist.length } });
  } catch (err) { next(err); }
});

// ─── Questions ────────────────────────────────────────────────────────────────

router.get("/questions", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const questions = await svc.getQuestions(id);
    res.json({ success: true, data: questions, meta: { total: questions.length } });
  } catch (err) { next(err); }
});

router.post("/questions/:qid/answer", async (req, res, next) => {
  try {
    const { id, qid } = req.params as { id: string; qid: string };
    const { answer } = req.body as { answer?: string };

    if (typeof answer !== "string" || !answer.trim()) {
      res.status(400).json({ success: false, error: { message: "answer is required" } });
      return;
    }

    const result = await svc.answerQuestion(id, qid, answer.trim());
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// ─── Deployment Summary ───────────────────────────────────────────────────────

router.get("/deployment-summary", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    let summary = await svc.getSummary(id);
    if (!summary) {
      // Auto-analyze if no summary exists
      const result = await svc.analyze(id);
      summary = result.summary;
    }
    res.json({ success: true, data: summary });
  } catch (err) { next(err); }
});

export default router;
