/**
 * GraphSerializer — Strategy Pattern for export formats.
 *
 * Supported: JSON, YAML (hand-rolled, no external dep), Markdown summary.
 */

import type { KnowledgeGraph, ExportFormat, GraphNode } from "./types";

// ─── Serializer interface ─────────────────────────────────────────────────────

interface SerializerStrategy {
  serialize(graph: KnowledgeGraph): string;
}

// ─── JSON ─────────────────────────────────────────────────────────────────────

class JsonSerializer implements SerializerStrategy {
  serialize(graph: KnowledgeGraph): string {
    return JSON.stringify(graph, null, 2);
  }
}

// ─── YAML (hand-rolled for the graph structure) ───────────────────────────────

class YamlSerializer implements SerializerStrategy {
  serialize(graph: KnowledgeGraph): string {
    const lines: string[] = [];
    lines.push(`id: ${graph.id}`);
    lines.push(`projectId: ${graph.projectId}`);
    lines.push(`version: ${graph.version}`);
    lines.push("metadata:");
    lines.push(`  builtAt: ${graph.metadata.builtAt}`);
    lines.push(`  nodeCount: ${graph.metadata.nodeCount}`);
    lines.push(`  relationshipCount: ${graph.metadata.relationshipCount}`);
    lines.push(`  projectType: ${graph.metadata.projectType}`);
    lines.push(`  healthScore: ${graph.metadata.healthScore}`);
    lines.push(`  healthGrade: ${graph.metadata.healthGrade}`);
    lines.push("nodes:");
    for (const node of graph.nodes) {
      lines.push(`  - id: ${node.id}`);
      lines.push(`    type: ${node.type}`);
      lines.push(`    label: ${escapeYaml(node.label)}`);
      const propKeys = Object.keys(node.properties);
      if (propKeys.length > 0) {
        lines.push("    properties:");
        for (const key of propKeys) {
          lines.push(`      ${key}: ${escapeYaml(String(node.properties[key]))}`);
        }
      }
    }
    lines.push("relationships:");
    for (const rel of graph.relationships) {
      lines.push(`  - id: ${rel.id}`);
      lines.push(`    type: ${rel.type}`);
      lines.push(`    sourceId: ${rel.sourceId}`);
      lines.push(`    targetId: ${rel.targetId}`);
    }
    return lines.join("\n") + "\n";
  }
}

function escapeYaml(value: string): string {
  if (/[:\[\]{}&*#?,|<>=!%@`]/.test(value) || value.includes("\n")) {
    return `"${value.replace(/"/g, '\\"')}"`;
  }
  return value || '""';
}

// ─── Markdown ─────────────────────────────────────────────────────────────────

class MarkdownSerializer implements SerializerStrategy {
  serialize(graph: KnowledgeGraph): string {
    const lines: string[] = [];
    const { metadata } = graph;

    lines.push(`# Knowledge Graph — ${this._projectLabel(graph)}`);
    lines.push("");
    lines.push(`> Generated: ${metadata.builtAt}  `);
    lines.push(`> Version: ${graph.version} | Nodes: ${metadata.nodeCount} | Relationships: ${metadata.relationshipCount}`);
    lines.push("");

    // Health summary
    lines.push("## Health");
    lines.push("");
    lines.push(`| Score | Grade | Project Type |`);
    lines.push(`|-------|-------|--------------|`);
    lines.push(`| ${metadata.healthScore}/100 | ${metadata.healthGrade} | ${metadata.projectType} |`);
    lines.push("");

    // Group nodes by type
    const groups = this._groupByType(graph.nodes);
    const typeOrder = [
      "Language", "Framework", "Database", "ORM", "Authentication",
      "Storage", "AIProvider", "Service", "BuildCommand", "StartCommand",
      "Docker", "EnvironmentVariable", "Configuration", "Package", "Directory",
    ] as const;

    for (const type of typeOrder) {
      const nodes = groups.get(type);
      if (!nodes || nodes.length === 0) continue;

      lines.push(`## ${type}s`);
      lines.push("");

      for (const node of nodes) {
        const meta = Object.entries(node.properties)
          .filter(([, v]) => v !== undefined && v !== null && v !== "")
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ");
        lines.push(`- **${node.label}**${meta ? ` — ${meta}` : ""}`);
      }
      lines.push("");
    }

    // Relationships summary
    lines.push("## Relationships");
    lines.push("");
    lines.push(`| Type | Count |`);
    lines.push(`|------|-------|`);
    const relCounts = new Map<string, number>();
    for (const rel of graph.relationships) {
      relCounts.set(rel.type, (relCounts.get(rel.type) ?? 0) + 1);
    }
    for (const [type, count] of [...relCounts.entries()].sort()) {
      lines.push(`| ${type} | ${count} |`);
    }
    lines.push("");

    return lines.join("\n");
  }

  private _projectLabel(graph: KnowledgeGraph): string {
    const projectNode = graph.nodes.find(n => n.type === "Project");
    return projectNode ? String(projectNode.label) : graph.projectId;
  }

  private _groupByType(nodes: GraphNode[]): Map<string, GraphNode[]> {
    const map = new Map<string, GraphNode[]>();
    for (const node of nodes) {
      if (node.type === "Project") continue; // project is the header
      const bucket = map.get(node.type) ?? [];
      bucket.push(node);
      map.set(node.type, bucket);
    }
    return map;
  }
}

// ─── Public serializer ────────────────────────────────────────────────────────

const STRATEGIES: Record<ExportFormat, SerializerStrategy> = {
  json: new JsonSerializer(),
  yaml: new YamlSerializer(),
  markdown: new MarkdownSerializer(),
};

export class GraphSerializer {
  serialize(graph: KnowledgeGraph, format: ExportFormat): string {
    const strategy = STRATEGIES[format];
    return strategy.serialize(graph);
  }
}

export const graphSerializer = new GraphSerializer();
