/**
 * Atlas OS — Knowledge Graph Types
 *
 * All domain types for the Project Knowledge Graph Engine.
 * The graph is a property graph: every node and relationship carries
 * a typed properties bag so future agents can read structured data
 * without re-parsing source files.
 */

// ─── Node & Relationship types ────────────────────────────────────────────────

export const NODE_TYPES = [
  "Project",
  "Directory",
  "File",
  "Language",
  "Framework",
  "Package",
  "Dependency",
  "Database",
  "ORM",
  "Authentication",
  "Storage",
  "Cloud",
  "EnvironmentVariable",
  "API",
  "Route",
  "BuildCommand",
  "StartCommand",
  "Docker",
  "Configuration",
  "AIProvider",
  "Service",
] as const;

export type NodeType = (typeof NODE_TYPES)[number];

export const RELATIONSHIP_TYPES = [
  "USES",
  "DEPENDS_ON",
  "CONTAINS",
  "GENERATES",
  "CONNECTS_TO",
  "IMPORTS",
  "CALLS",
  "EXPOSES",
  "IMPLEMENTS",
  "EXTENDS",
  "REFERENCES",
] as const;

export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

// ─── Core graph primitives ────────────────────────────────────────────────────

export interface GraphNode {
  readonly id: string;
  readonly type: NodeType;
  readonly label: string;
  readonly properties: Record<string, unknown>;
}

export interface GraphRelationship {
  readonly id: string;
  readonly type: RelationshipType;
  readonly sourceId: string;
  readonly targetId: string;
  readonly properties: Record<string, unknown>;
}

// ─── Full graph ───────────────────────────────────────────────────────────────

export interface GraphMetadata {
  readonly builtAt: string;
  readonly nodeCount: number;
  readonly relationshipCount: number;
  readonly projectType: string;
  readonly healthScore: number;
  readonly healthGrade: string;
  readonly intelligenceId: string | null;
}

export interface KnowledgeGraph {
  readonly id: string;
  readonly projectId: string;
  readonly version: number;
  readonly nodes: GraphNode[];
  readonly relationships: GraphRelationship[];
  readonly metadata: GraphMetadata;
}

// ─── Query engine ─────────────────────────────────────────────────────────────

export const GRAPH_QUERY_TYPES = [
  "frameworks",
  "backend",
  "frontend",
  "databases",
  "environment_variables",
  "ai_providers",
  "authentication",
  "apis",
  "build_commands",
  "docker",
  "services",
  "health",
  "dependencies",
  "languages",
  "orms",
  "storage",
  "configuration",
  "packages",
  "all_nodes",
] as const;

export type GraphQueryType = (typeof GRAPH_QUERY_TYPES)[number];

export interface GraphQuery {
  readonly type: GraphQueryType;
  /** Narrow results to a specific node type */
  readonly nodeType?: NodeType;
  /** Case-insensitive full-text search across label and string properties */
  readonly search?: string;
  readonly limit?: number;
}

export interface GraphQueryResult {
  readonly nodes: GraphNode[];
  readonly relationships: GraphRelationship[];
  readonly metadata: {
    readonly queryType: GraphQueryType;
    readonly resultCount: number;
    readonly durationMs: number;
  };
}

// ─── Export ───────────────────────────────────────────────────────────────────

export const EXPORT_FORMATS = ["json", "yaml", "markdown"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

// ─── Status ───────────────────────────────────────────────────────────────────

export type KnowledgeGraphStatus = "building" | "ready" | "failed";
