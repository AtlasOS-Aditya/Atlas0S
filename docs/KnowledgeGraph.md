# Atlas OS — Knowledge Graph

## Overview

The **Project Knowledge Graph** is the single source of truth for every uploaded project. It transforms the raw output of the Project Intelligence Engine (Mission 3) into a rich, queryable property graph of nodes and relationships.

Every future AI Agent queries the Knowledge Graph instead of rescanning project files.

## Architecture

```
IntelligenceReport
      │
      ▼
 GraphBuilder            ← converts report into nodes + relationships
      │
      ▼
 KnowledgeGraph           ← typed property graph
      │
      ├── GraphRepository  ← persists to PostgreSQL (project_knowledge_graph)
      ├── GraphCache       ← in-memory TTL cache (1 hour)
      ├── GraphIndexer     ← O(1) lookup by id / type / adjacency
      ├── GraphQueryEngine ← executes named queries
      └── GraphSerializer  ← exports as JSON / YAML / Markdown
```

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/projects/:id/graph` | Latest ready graph |
| POST | `/api/v1/projects/:id/graph/build` | Trigger rebuild (202) |
| GET | `/api/v1/projects/:id/graph/status` | Build status |
| POST | `/api/v1/projects/:id/graph/query` | Named query |
| GET | `/api/v1/projects/:id/graph/export?format=json\|yaml\|markdown` | Export |
| GET | `/api/v1/projects/:id/graph/history` | Version history |

## Auto-Trigger

The graph is automatically rebuilt whenever an `AnalysisCompleted` event fires (i.e., after every ZIP upload and intelligence analysis).

## Query Types

See [NodeTypes.md](NodeTypes.md) for the full list of node types and [RelationshipTypes.md](RelationshipTypes.md) for relationship types.

Supported query types: `frameworks`, `backend`, `frontend`, `databases`, `orms`, `authentication`, `storage`, `ai_providers`, `services`, `languages`, `environment_variables`, `build_commands`, `docker`, `configuration`, `packages`, `dependencies`, `apis`, `health`, `all_nodes`.

## Version History

Every rebuild creates a new row with an incremented version. Previous versions are retained for audit purposes. The latest `status=ready` version is always served.
