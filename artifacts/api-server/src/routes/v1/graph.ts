/**
 * Graph Routes — /api/v1/projects/:id/graph
 *
 * GET    /                  — latest knowledge graph
 * POST   /build             — trigger rebuild (202)
 * POST   /query             — query the graph
 * GET    /export            — export (format=json|yaml|markdown)
 * GET    /history           — version history (DB rows)
 */

import { Router, type Request, type Response } from "express";
import { knowledgeGraphService } from "../../knowledge-graph/knowledge-graph-service";
import { EXPORT_FORMATS, GRAPH_QUERY_TYPES, type ExportFormat, type GraphQueryType } from "../../knowledge-graph/types";

const router = Router({ mergeParams: true });

// GET /api/v1/projects/:id/graph
router.get("/", async (req: Request, res: Response) => {
  const projectId = req.params["id"] as string;

  const graph = await knowledgeGraphService.getGraph(projectId);
  if (!graph) {
    res.status(404).json({ success: false, error: "No knowledge graph found. Trigger a build first." });
    return;
  }

  res.json({ success: true, data: graph });
});

// POST /api/v1/projects/:id/graph/build
router.post("/build", async (req: Request, res: Response) => {
  const projectId = req.params["id"] as string;
  const { intelligenceId } = (req.body ?? {}) as { intelligenceId?: string };

  const result = await knowledgeGraphService.triggerBuild(projectId, intelligenceId);

  if (!result.graphId) {
    res.status(422).json({
      success: false,
      error: "No completed intelligence report found. Run intelligence analysis first.",
    });
    return;
  }

  res.status(202).json({
    success: true,
    data: {
      graphId: result.graphId,
      projectId,
      message: "Graph build started. Poll GET /graph for results.",
    },
  });
});

// POST /api/v1/projects/:id/graph/query
router.post("/query", async (req: Request, res: Response) => {
  const projectId = req.params["id"] as string;
  const { type, nodeType, search, limit } = (req.body ?? {}) as {
    type?: string;
    nodeType?: string;
    search?: string;
    limit?: number;
  };

  if (!type || !GRAPH_QUERY_TYPES.includes(type as GraphQueryType)) {
    res.status(400).json({
      success: false,
      error: `Invalid query type. Must be one of: ${GRAPH_QUERY_TYPES.join(", ")}`,
    });
    return;
  }

  const result = await knowledgeGraphService.queryGraph(projectId, {
    type: type as GraphQueryType,
    nodeType: nodeType as never,
    search,
    limit,
  });

  if (!result) {
    res.status(404).json({ success: false, error: "No knowledge graph found for this project." });
    return;
  }

  res.json({ success: true, data: result });
});

// GET /api/v1/projects/:id/graph/export?format=json|yaml|markdown
router.get("/export", async (req: Request, res: Response) => {
  const projectId = req.params["id"] as string;
  const format = (req.query["format"] as string) ?? "json";

  if (!EXPORT_FORMATS.includes(format as ExportFormat)) {
    res.status(400).json({
      success: false,
      error: `Invalid format. Must be one of: ${EXPORT_FORMATS.join(", ")}`,
    });
    return;
  }

  const content = await knowledgeGraphService.exportGraph(projectId, format as ExportFormat);
  if (!content) {
    res.status(404).json({ success: false, error: "No knowledge graph found." });
    return;
  }

  const contentTypes: Record<ExportFormat, string> = {
    json: "application/json",
    yaml: "application/yaml",
    markdown: "text/markdown",
  };
  const extensions: Record<ExportFormat, string> = {
    json: "json",
    yaml: "yaml",
    markdown: "md",
  };

  const fmt = format as ExportFormat;
  res.setHeader("Content-Type", contentTypes[fmt]);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="knowledge-graph-${projectId}.${extensions[fmt]}"`,
  );
  res.send(content);
});

// GET /api/v1/projects/:id/graph/status
router.get("/status", async (req: Request, res: Response) => {
  const projectId = req.params["id"] as string;
  const rows = await knowledgeGraphService.getVersionHistory(projectId);
  const latest = rows[0];
  if (!latest) {
    res.json({ success: true, data: { status: "none" } });
    return;
  }
  res.json({
    success: true,
    data: {
      status: latest.status,
      version: latest.version,
      builtAt: latest.builtAt,
      completedAt: latest.completedAt,
      error: latest.error,
    },
  });
});

// GET /api/v1/projects/:id/graph/history
router.get("/history", async (req: Request, res: Response) => {
  const projectId = req.params["id"] as string;
  const history = await knowledgeGraphService.getVersionHistory(projectId);
  // Strip large graph blobs from history listing
  const slim = history.map(({ graph: _g, ...row }) => row);
  res.json({ success: true, data: slim });
});

export default router;
