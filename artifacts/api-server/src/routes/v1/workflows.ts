import { Router } from "express";
import { workflowEngineService } from "../../workflow-engine/workflow-engine-service";
import { projectService } from "../../services/project-service";
import type { WorkflowType, ControlAction } from "../../workflow-engine/types";

// ============================================================
// Workflow Routes
// /api/v1/workflow-definitions  — CRUD for definitions
// /api/v1/workflow-runs          — run management (global)
// /api/v1/projects/:id/workflow-runs — project-scoped runs
// ============================================================

const router = Router({ mergeParams: true });

// ─── Definitions ──────────────────────────────────────────────────────────────

/** GET /api/v1/workflow-definitions */
router.get("/workflow-definitions", async (_req, res, next) => {
  try {
    const definitions = await workflowEngineService.listDefinitions();
    res.json({ success: true, data: definitions });
  } catch (err) { next(err); }
});

/** GET /api/v1/workflow-definitions/:defId */
router.get("/workflow-definitions/:defId", async (req, res, next) => {
  try {
    const { defId } = req.params as { defId: string };
    const def = await workflowEngineService.getDefinition(defId);
    if (!def) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: `Definition "${defId}" not found` } });
      return;
    }
    res.json({ success: true, data: def });
  } catch (err) { next(err); }
});

// ─── Runs (global) ────────────────────────────────────────────────────────────

/** GET /api/v1/workflow-runs */
router.get("/workflow-runs", async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
    const runs = await workflowEngineService.listRuns(undefined, limit);
    res.json({ success: true, data: runs });
  } catch (err) { next(err); }
});

/** GET /api/v1/workflow-runs/:runId */
router.get("/workflow-runs/:runId", async (req, res, next) => {
  try {
    const { runId } = req.params as { runId: string };
    const run = await workflowEngineService.getRun(runId);
    if (!run) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: `Run "${runId}" not found` } });
      return;
    }
    res.json({ success: true, data: run });
  } catch (err) { next(err); }
});

/** POST /api/v1/workflow-runs — start a run by definitionId or type */
router.post("/workflow-runs", async (req, res, next) => {
  try {
    const { definitionId, projectId, variables, type } = (req.body ?? {}) as {
      definitionId?: string;
      projectId?: string;
      variables?: Record<string, unknown>;
      type?: WorkflowType;
    };

    if (!definitionId && !type) {
      res.status(400).json({ success: false, error: { code: "BAD_REQUEST", message: "Either definitionId or type is required" } });
      return;
    }

    let run;
    if (definitionId) {
      run = await workflowEngineService.startRun(definitionId, { projectId, variables: variables ?? {} });
    } else {
      const runId = await workflowEngineService.startRunByType(type!, { projectId, variables: variables ?? {} });
      if (!runId) {
        res.status(404).json({ success: false, error: { code: "NO_DEFINITION", message: `No definition found for type "${type}"` } });
        return;
      }
      run = await workflowEngineService.getRun(runId);
    }

    res.status(202).json({ success: true, data: run });
  } catch (err) { next(err); }
});

/** PATCH /api/v1/workflow-runs/:runId — pause / resume / cancel / provide-input */
router.patch("/workflow-runs/:runId", async (req, res, next) => {
  try {
    const { runId } = req.params as { runId: string };
    const { action, variables } = (req.body ?? {}) as {
      action?: ControlAction | "provide-input";
      variables?: Record<string, unknown>;
    };

    if (!action) {
      res.status(400).json({ success: false, error: { code: "BAD_REQUEST", message: "action is required" } });
      return;
    }

    if (action === "provide-input") {
      if (!variables || Object.keys(variables).length === 0) {
        res.status(400).json({ success: false, error: { code: "BAD_REQUEST", message: "variables required for provide-input" } });
        return;
      }
      await workflowEngineService.provideInput(runId, variables);
    } else {
      await workflowEngineService.controlRun(runId, action as ControlAction, variables);
    }

    const updated = await workflowEngineService.getRun(runId);
    res.json({ success: true, data: updated });
  } catch (err) { next(err); }
});

/** GET /api/v1/workflow-runs/:runId/history */
router.get("/workflow-runs/:runId/history", async (req, res, next) => {
  try {
    const { runId } = req.params as { runId: string };
    const history = await workflowEngineService.getRunHistory(runId);
    res.json({ success: true, data: history });
  } catch (err) { next(err); }
});

// ─── Project-scoped runs ──────────────────────────────────────────────────────

/** GET /api/v1/projects/:id/workflow-runs */
router.get("/projects/:id/workflow-runs", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const project = await projectService.getProject(id);
    if (!project) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Project not found" } });
      return;
    }
    const limit = Math.min(Number(req.query["limit"] ?? 20), 100);
    const runs = await workflowEngineService.listRuns(id, limit);
    res.json({ success: true, data: runs });
  } catch (err) { next(err); }
});

/** POST /api/v1/projects/:id/workflow-runs — start a run scoped to a project */
router.post("/projects/:id/workflow-runs", async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const project = await projectService.getProject(id);
    if (!project) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Project not found" } });
      return;
    }

    const { definitionId, variables, type } = (req.body ?? {}) as {
      definitionId?: string;
      variables?: Record<string, unknown>;
      type?: WorkflowType;
    };

    if (!definitionId && !type) {
      res.status(400).json({ success: false, error: { code: "BAD_REQUEST", message: "Either definitionId or type is required" } });
      return;
    }

    let run;
    if (definitionId) {
      run = await workflowEngineService.startRun(definitionId, { projectId: id, variables: variables ?? {} });
    } else {
      const runId = await workflowEngineService.startRunByType(type!, { projectId: id, variables: variables ?? {} });
      if (!runId) {
        res.status(404).json({ success: false, error: { code: "NO_DEFINITION", message: `No definition for type "${type}"` } });
        return;
      }
      run = await workflowEngineService.getRun(runId);
    }

    res.status(202).json({ success: true, data: run });
  } catch (err) { next(err); }
});

export default router;
