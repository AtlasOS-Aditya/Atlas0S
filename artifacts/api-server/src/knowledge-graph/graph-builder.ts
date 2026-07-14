/**
 * GraphBuilder — converts an IntelligenceReport into a KnowledgeGraph.
 *
 * Design notes:
 * - Does NOT rescan files; all data comes from the existing IntelligenceReport.
 * - Uses a NodeFactory (static methods) for consistent node creation.
 * - Uses a RelationshipFactory for consistent relationship creation.
 * - Production deps are limited to 30 nodes; dev deps to 15 to keep graphs
 *   navigable. The full dep list is still in the node properties.
 */

import { v4 as uuidv4 } from "uuid";
import type { IntelligenceReport, DetectedItem } from "../intelligence/types";
import type {
  KnowledgeGraph,
  GraphNode,
  GraphRelationship,
  NodeType,
  RelationshipType,
} from "./types";

// ─── Max dependency nodes shown in the graph ──────────────────────────────────

const MAX_PROD_DEPS = 30;
const MAX_DEV_DEPS = 15;

// ─── Framework classification ─────────────────────────────────────────────────

const BACKEND_FRAMEWORKS = new Set([
  "Express", "Fastify", "NestJS", "Hono", "Koa", "Elysia",
  "Flask", "Django", "FastAPI", "Rails", "Laravel", "Spring Boot",
  "ASP.NET", "Gin", "Echo", "Fiber", "Actix",
]);

const FRONTEND_FRAMEWORKS = new Set([
  "React", "Vue", "Angular", "Svelte", "Solid", "Preact", "Lit", "Qwik", "Alpine",
]);

const FULLSTACK_FRAMEWORKS = new Set([
  "Next.js", "Nuxt", "SvelteKit", "Remix", "Astro", "RedwoodJS", "Blitz",
]);

function classifyFramework(name: string): "backend" | "frontend" | "fullstack" | "tooling" {
  if (BACKEND_FRAMEWORKS.has(name)) return "backend";
  if (FRONTEND_FRAMEWORKS.has(name)) return "frontend";
  if (FULLSTACK_FRAMEWORKS.has(name)) return "fullstack";
  return "tooling";
}

// ─── Node Factory ─────────────────────────────────────────────────────────────

class NodeFactory {
  static project(
    projectId: string,
    name: string,
    projectType: string,
    health: { overallScore: number; grade: string },
  ): GraphNode {
    return {
      id: `project-${projectId}`,
      type: "Project",
      label: name,
      properties: { projectId, projectType, healthScore: health.overallScore, healthGrade: health.grade },
    };
  }

  static language(name: string, fileCount: number, percentage: number): GraphNode {
    return {
      id: `lang-${name.toLowerCase()}`,
      type: "Language",
      label: name,
      properties: { fileCount, percentage },
    };
  }

  static framework(item: DetectedItem): GraphNode {
    return {
      id: `fw-${item.name.toLowerCase().replace(/\s+/g, "-")}`,
      type: "Framework",
      label: item.name,
      properties: {
        confidence: item.confidence,
        evidence: item.evidence,
        category: classifyFramework(item.name),
      },
    };
  }

  static database(item: DetectedItem): GraphNode {
    return {
      id: `db-${item.name.toLowerCase().replace(/\s+/g, "-")}`,
      type: "Database",
      label: item.name,
      properties: { confidence: item.confidence, evidence: item.evidence },
    };
  }

  static orm(item: DetectedItem): GraphNode {
    return {
      id: `orm-${item.name.toLowerCase().replace(/\s+/g, "-")}`,
      type: "ORM",
      label: item.name,
      properties: { confidence: item.confidence, evidence: item.evidence },
    };
  }

  static authentication(item: DetectedItem): GraphNode {
    return {
      id: `auth-${item.name.toLowerCase().replace(/\s+/g, "-")}`,
      type: "Authentication",
      label: item.name,
      properties: { confidence: item.confidence, evidence: item.evidence },
    };
  }

  static storage(item: DetectedItem): GraphNode {
    return {
      id: `storage-${item.name.toLowerCase().replace(/\s+/g, "-")}`,
      type: "Storage",
      label: item.name,
      properties: { confidence: item.confidence, evidence: item.evidence },
    };
  }

  static aiProvider(item: DetectedItem): GraphNode {
    return {
      id: `ai-${item.name.toLowerCase().replace(/\s+/g, "-")}`,
      type: "AIProvider",
      label: item.name,
      properties: { confidence: item.confidence, evidence: item.evidence },
    };
  }

  static envVar(name: string, required: boolean): GraphNode {
    return {
      id: `env-${name.toLowerCase()}`,
      type: "EnvironmentVariable",
      label: name,
      properties: { required },
    };
  }

  static buildCommand(command: string, kind: "build" | "dev"): GraphNode {
    return {
      id: `build-cmd-${kind}`,
      type: "BuildCommand",
      label: command,
      properties: { kind },
    };
  }

  static startCommand(command: string): GraphNode {
    return {
      id: "start-cmd",
      type: "StartCommand",
      label: command,
      properties: {},
    };
  }

  static docker(): GraphNode {
    return {
      id: "docker",
      type: "Docker",
      label: "Docker",
      properties: { hasDockerfile: true },
    };
  }

  static configuration(filename: string): GraphNode {
    return {
      id: `config-${filename.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
      type: "Configuration",
      label: filename,
      properties: { filename },
    };
  }

  static packageNode(
    name: string,
    version: string,
    depType: "production" | "development",
  ): GraphNode {
    return {
      id: `pkg-${depType === "development" ? "dev-" : ""}${name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
      type: "Package",
      label: name,
      properties: { version, dependencyType: depType },
    };
  }

  static service(name: string, role: string): GraphNode {
    return {
      id: `svc-${name.toLowerCase().replace(/\s+/g, "-")}`,
      type: "Service",
      label: name,
      properties: { role },
    };
  }
}

// ─── Relationship Factory ─────────────────────────────────────────────────────

class RelationshipFactory {
  static create(
    type: RelationshipType,
    sourceId: string,
    targetId: string,
    properties: Record<string, unknown> = {},
  ): GraphRelationship {
    return {
      id: `${type}-${sourceId}-${targetId}`,
      type,
      sourceId,
      targetId,
      properties,
    };
  }
}

// ─── Builder ──────────────────────────────────────────────────────────────────

export class GraphBuilder {
  private readonly _nodes = new Map<string, GraphNode>();
  private readonly _rels = new Map<string, GraphRelationship>();

  private _addNode(node: GraphNode): void {
    // Deduplicate by id — first writer wins
    if (!this._nodes.has(node.id)) {
      this._nodes.set(node.id, node);
    }
  }

  private _addRel(rel: GraphRelationship): void {
    if (!this._rels.has(rel.id)) {
      this._rels.set(rel.id, rel);
    }
  }

  private _link(
    type: RelationshipType,
    sourceId: string,
    targetId: string,
    properties: Record<string, unknown> = {},
  ): void {
    this._addRel(RelationshipFactory.create(type, sourceId, targetId, properties));
  }

  build(
    graphId: string,
    version: number,
    report: IntelligenceReport,
    intelligenceId: string | null,
  ): KnowledgeGraph {
    const projectNodeId = `project-${report.projectId}`;

    // ── Project root node ─────────────────────────────────────────────────────
    this._addNode(NodeFactory.project(
      report.projectId,
      report.projectName,
      report.projectType,
      report.health,
    ));

    // ── Languages ─────────────────────────────────────────────────────────────
    for (const lang of report.stack.languages) {
      const n = NodeFactory.language(lang.name, lang.fileCount, lang.percentage);
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── Frameworks ────────────────────────────────────────────────────────────
    for (const fw of report.stack.frameworks) {
      const n = NodeFactory.framework(fw);
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── Databases ─────────────────────────────────────────────────────────────
    for (const dbItem of report.stack.databases) {
      const n = NodeFactory.database(dbItem);
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── ORMs ──────────────────────────────────────────────────────────────────
    for (const ormItem of report.stack.orms) {
      const n = NodeFactory.orm(ormItem);
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);

      // ORMs connect to databases (first match)
      if (report.stack.databases.length > 0) {
        const dbNode = NodeFactory.database(report.stack.databases[0]!);
        this._link("CONNECTS_TO", n.id, dbNode.id);
      }
    }

    // ── Authentication ────────────────────────────────────────────────────────
    for (const authItem of report.stack.auth) {
      const n = NodeFactory.authentication(authItem);
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── Storage ───────────────────────────────────────────────────────────────
    for (const storageItem of report.stack.storage) {
      const n = NodeFactory.storage(storageItem);
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── AI Providers ──────────────────────────────────────────────────────────
    for (const aiItem of report.stack.aiProviders) {
      const n = NodeFactory.aiProvider(aiItem);
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── Package Manager (Service node) ────────────────────────────────────────
    if (report.stack.packageManager) {
      const n = NodeFactory.service(report.stack.packageManager.name, "package-manager");
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── Build & Start Commands ────────────────────────────────────────────────
    if (report.build.buildCommand) {
      const n = NodeFactory.buildCommand(report.build.buildCommand, "build");
      this._addNode(n);
      this._link("CONTAINS", projectNodeId, n.id);
    }
    if (report.build.devCommand) {
      const n = NodeFactory.buildCommand(report.build.devCommand, "dev");
      this._addNode(n);
      this._link("CONTAINS", projectNodeId, n.id);
    }
    if (report.build.startCommand) {
      const n = NodeFactory.startCommand(report.build.startCommand);
      this._addNode(n);
      this._link("CONTAINS", projectNodeId, n.id);
    }

    // ── Docker ────────────────────────────────────────────────────────────────
    const hasDockerfile =
      report.scan.configFiles.some(f => f === "Dockerfile" || f.toLowerCase().includes("dockerfile")) ||
      report.scan.buildFiles.some(f => f.toLowerCase().includes("dockerfile"));

    if (hasDockerfile) {
      const n = NodeFactory.docker();
      this._addNode(n);
      this._link("USES", projectNodeId, n.id);
    }

    // ── Configuration files ───────────────────────────────────────────────────
    for (const cfg of report.scan.configFiles) {
      const n = NodeFactory.configuration(cfg);
      this._addNode(n);
      this._link("CONTAINS", projectNodeId, n.id);
    }

    // ── Production dependencies ───────────────────────────────────────────────
    const prodDeps = report.dependencies.production.slice(0, MAX_PROD_DEPS);
    for (const dep of prodDeps) {
      const n = NodeFactory.packageNode(dep.name, dep.version, "production");
      this._addNode(n);
      this._link("DEPENDS_ON", projectNodeId, n.id, { dependencyType: "production" });
    }

    // ── Dev dependencies ──────────────────────────────────────────────────────
    const devDeps = report.dependencies.development.slice(0, MAX_DEV_DEPS);
    for (const dep of devDeps) {
      const n = NodeFactory.packageNode(dep.name, dep.version, "development");
      this._addNode(n);
      this._link("DEPENDS_ON", projectNodeId, n.id, { dependencyType: "development" });
    }

    // ── Environment variables ─────────────────────────────────────────────────
    for (const ev of report.environment.required) {
      const n = NodeFactory.envVar(ev, true);
      this._addNode(n);
      this._link("REFERENCES", projectNodeId, n.id);
    }
    for (const ev of report.environment.optional) {
      const n = NodeFactory.envVar(ev, false);
      this._addNode(n);
      this._link("REFERENCES", projectNodeId, n.id);
    }

    // ── Monorepo apps / libs (Directory nodes) ────────────────────────────────
    if (report.monorepo.isMonorepo) {
      for (const app of report.monorepo.apps) {
        const n: GraphNode = {
          id: `dir-app-${app.replace(/[^a-z0-9]/gi, "-")}`,
          type: "Directory",
          label: app,
          properties: { role: "app", monorepoPackage: true },
        };
        this._addNode(n);
        this._link("CONTAINS", projectNodeId, n.id);
      }
      for (const lib of report.monorepo.libs) {
        const n: GraphNode = {
          id: `dir-lib-${lib.replace(/[^a-z0-9]/gi, "-")}`,
          type: "Directory",
          label: lib,
          properties: { role: "lib", monorepoPackage: true },
        };
        this._addNode(n);
        this._link("CONTAINS", projectNodeId, n.id);
      }
    }

    const nodes = [...this._nodes.values()];
    const relationships = [...this._rels.values()];

    return {
      id: graphId,
      projectId: report.projectId,
      version,
      nodes,
      relationships,
      metadata: {
        builtAt: new Date().toISOString(),
        nodeCount: nodes.length,
        relationshipCount: relationships.length,
        projectType: report.projectType,
        healthScore: report.health.overallScore,
        healthGrade: report.health.grade,
        intelligenceId,
      },
    };
  }
}

export function buildKnowledgeGraph(
  graphId: string,
  version: number,
  report: IntelligenceReport,
  intelligenceId: string | null,
): KnowledgeGraph {
  return new GraphBuilder().build(graphId, version, report, intelligenceId);
}
