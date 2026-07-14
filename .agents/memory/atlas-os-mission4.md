---
name: Atlas OS Mission 4 — Project Knowledge Graph Engine
description: Architecture, constraints, and gotchas for the Knowledge Graph subsystem
---

## What was built

Project Knowledge Graph Engine: converts IntelligenceReport → typed property graph (nodes + relationships), persists to DB with version history, exposes REST API, and renders an interactive React Flow visualization in the frontend.

## File layout

**Backend:** `artifacts/api-server/src/knowledge-graph/`
- `types.ts` — all KG types: NodeType, RelationshipType, KnowledgeGraph, GraphQuery, ExportFormat
- `graph-builder.ts` — converts IntelligenceReport → KnowledgeGraph (NodeFactory + RelationshipFactory + GraphBuilder class)
- `graph-indexer.ts` — O(1) lookup by id/type/adjacency (built from a graph, query-only)
- `graph-query-engine.ts` — Strategy Pattern for 19 query types
- `graph-serializer.ts` — Strategy Pattern for JSON/YAML/Markdown export (no external deps)
- `graph-cache.ts` — in-memory TTL cache (1 hour default), singleton `graphCache`
- `graph-repository.ts` — DB access for project_knowledge_graph table
- `knowledge-graph-service.ts` — public façade; auto-triggered by AnalysisCompleted event

**Routes:** `artifacts/api-server/src/routes/v1/graph.ts` — mounted at `/projects/:id/graph` with mergeParams
- GET `/` — latest ready graph
- POST `/build` — trigger (202); body is optional (`req.body ?? {}` guard required)
- GET `/status` — build status (none | building | ready | failed)
- POST `/query` — named query
- GET `/export?format=json|yaml|markdown` — file download
- GET `/history` — version list (graph blobs stripped)

**DB table:** `lib/db/src/schema/project-knowledge-graph.ts` — `project_knowledge_graph`

**Frontend:** `artifacts/atlas-os/src/components/knowledge-graph/`
- `graph-constants.ts` — NODE_COLORS, NODE_ICONS, HIDDEN_BY_DEFAULT, REL_COLORS (shared palette)
- `GraphVisualization.tsx` — React Flow canvas; radial layout; type filter chips; onNodeClick selects node
- `NodeDetailPanel.tsx` — slide-in panel for selected node (properties + connections)
- `KnowledgeGraphPanel.tsx` — orchestrates states (none/building/ready/failed); toolbar with export + rebuild

**Package:** `@xyflow/react` added to atlas-os frontend.

## Key design decisions

**GraphBuilder limits:** 30 production + 15 dev Package nodes to keep graphs navigable. Full dep list still in properties.

**req.body guard:** The POST /build and POST /query routes must use `(req.body ?? {})` because POST requests with no Content-Type body have `req.body = undefined`.

**Auto-trigger chain:** ZipExtracted → IntelligenceService → AnalysisCompleted → KnowledgeGraphService. Graph is always ready within seconds of ZIP upload.

**No codegen:** Frontend uses raw fetch hooks (`use-knowledge-graph.ts`) and manual type mirrors (`types/knowledge-graph.ts`), matching the intelligence engine pattern.

**YAML serializer:** Hand-rolled — no external yaml package. Handles the specific graph structure; sufficient for the use case.

**Hidden by default:** Package, Configuration, File nodes are toggled off in the visualization (`HIDDEN_BY_DEFAULT` set in graph-constants.ts) to reduce noise on first render.

**React Flow:** Uses `colorMode="dark"` and `proOptions={{ hideAttribution: true }}`. Custom node type `atlasNode`. Layout is radial (computed in `computeLayout()` using trigonometry).

**lib/db rebuild constraint:** Same as Mission 3 — after adding new schema files, must run `cd lib/db && npx tsc -p tsconfig.json` before api-server typecheck.

## Events added

`GraphBuildStarted`, `GraphBuildCompleted` (nodeCount, relationshipCount), `GraphBuildFailed` — all in events.ts + AtlasEventMap.

## Version history

Every rebuild creates a new `project_knowledge_graph` row with incrementing `version`. `GET /graph` returns the latest `status=ready` row. `GET /history` strips the `graph` JSON blob from responses.
