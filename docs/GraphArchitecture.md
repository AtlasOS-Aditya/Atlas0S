# Knowledge Graph — Architecture

## Core Classes

### GraphBuilder
Converts an `IntelligenceReport` into a `KnowledgeGraph` without rescanning files.

- **Pattern**: Factory Pattern (NodeFactory + RelationshipFactory)
- **Input**: `IntelligenceReport` (from intelligence engine)
- **Output**: `KnowledgeGraph` (nodes + relationships)
- **Deduplication**: Nodes are deduplicated by ID; first writer wins
- **Dep limits**: 30 production + 15 dev packages to keep graphs navigable

### GraphIndexer
Builds in-memory indexes over a `KnowledgeGraph` for O(1) lookups.

- `byId`: `Map<string, GraphNode>`
- `byType`: `Map<NodeType, GraphNode[]>`
- `outgoing`: `Map<string, GraphRelationship[]>` (adjacency list)
- `incoming`: `Map<string, GraphRelationship[]>` (reverse adjacency)

### GraphQueryEngine
Executes named queries — **Strategy Pattern**.

Each `GraphQueryType` maps to a private strategy that filters nodes from the graph using the `GraphIndexer`. Results include the matched nodes and their direct inter-node relationships.

### GraphSerializer
Exports the graph in three formats — **Strategy Pattern**.

| Format | Strategy Class | Output |
|--------|---------------|--------|
| `json` | `JsonSerializer` | Pretty-printed JSON |
| `yaml` | `YamlSerializer` | Hand-rolled YAML (no external deps) |
| `markdown` | `MarkdownSerializer` | Human-readable summary with tables |

### GraphCache
In-memory TTL cache (default 1 hour per project). Invalidated automatically on every successful rebuild.

### GraphRepository
Repository Pattern. Reads/writes the `project_knowledge_graph` table. Every rebuild creates a new versioned row; old versions are retained for history.

### KnowledgeGraphService
Public façade. Orchestrates builder → repository → cache → event publishing.

Events emitted: `GraphBuildStarted`, `GraphBuildCompleted`, `GraphBuildFailed`.

## Data Flow

```
1. User uploads ZIP
2. ZipExtracted event → IntelligenceService.triggerAnalysis()
3. AnalysisCompleted event → KnowledgeGraphService.triggerBuild()
4. GraphBuilder converts IntelligenceReport → KnowledgeGraph
5. GraphRepository persists to project_knowledge_graph table
6. GraphCache stores in-memory for fast reads
7. GraphBuildCompleted event emitted
8. Frontend polls GET /graph → receives complete graph
```

## Database Schema

```sql
CREATE TABLE project_knowledge_graph (
  id              TEXT PRIMARY KEY,
  project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version         INTEGER NOT NULL DEFAULT 1,
  graph           JSONB,              -- KnowledgeGraph when status=ready
  intelligence_id TEXT,               -- FK to project_intelligence
  status          TEXT NOT NULL DEFAULT 'building',
  error           TEXT,
  built_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at    TIMESTAMPTZ
);
```

## Frontend

- `KnowledgeGraphPanel` — orchestrates states (no graph / building / ready / failed)
- `GraphVisualization` — React Flow canvas with radial layout
- `NodeDetailPanel` — slide-in panel for selected node details
- `graph-constants.ts` — shared colour palette and icon map
- `useKnowledgeGraph` / `useGraphStatus` / `useBuildGraph` — raw fetch hooks (no codegen)
