/**
 * Atlas OS — Knowledge Graph Frontend Types
 *
 * Mirror of the backend knowledge-graph/types.ts — kept in sync manually
 * (no codegen for this engine, matching the intelligence pattern).
 */

export type NodeType =
  | "Project" | "Directory" | "File" | "Language" | "Framework"
  | "Package" | "Dependency" | "Database" | "ORM" | "Authentication"
  | "Storage" | "Cloud" | "EnvironmentVariable" | "API" | "Route"
  | "BuildCommand" | "StartCommand" | "Docker" | "Configuration"
  | "AIProvider" | "Service";

export type RelationshipType =
  | "USES" | "DEPENDS_ON" | "CONTAINS" | "GENERATES" | "CONNECTS_TO"
  | "IMPORTS" | "CALLS" | "EXPOSES" | "IMPLEMENTS" | "EXTENDS" | "REFERENCES";

export interface GraphNode {
  id: string;
  type: NodeType;
  label: string;
  properties: Record<string, unknown>;
}

export interface GraphRelationship {
  id: string;
  type: RelationshipType;
  sourceId: string;
  targetId: string;
  properties: Record<string, unknown>;
}

export interface GraphMetadata {
  builtAt: string;
  nodeCount: number;
  relationshipCount: number;
  projectType: string;
  healthScore: number;
  healthGrade: string;
  intelligenceId: string | null;
}

export interface KnowledgeGraph {
  id: string;
  projectId: string;
  version: number;
  nodes: GraphNode[];
  relationships: GraphRelationship[];
  metadata: GraphMetadata;
}

export type GraphQueryType =
  | "frameworks" | "backend" | "frontend" | "databases" | "environment_variables"
  | "ai_providers" | "authentication" | "apis" | "build_commands" | "docker"
  | "services" | "health" | "dependencies" | "languages" | "orms" | "storage"
  | "configuration" | "packages" | "all_nodes";

export type ExportFormat = "json" | "yaml" | "markdown";

export type KnowledgeGraphStatus = "none" | "building" | "ready" | "failed";

export interface GraphStatusResponse {
  status: KnowledgeGraphStatus;
  version?: number;
  builtAt?: string;
  completedAt?: string;
  error?: string;
}
