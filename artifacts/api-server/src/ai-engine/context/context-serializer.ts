import type { AIContext } from "../types";

export type ContextExportFormat = "json" | "yaml" | "markdown";

/** Serializes AIContext to various formats for export and storage */
export class ContextSerializer {
  serialize(context: AIContext, format: ContextExportFormat): string {
    switch (format) {
      case "json": return this._toJson(context);
      case "yaml": return this._toYaml(context);
      case "markdown": return this._toMarkdown(context);
    }
  }

  private _toJson(ctx: AIContext): string {
    return JSON.stringify(ctx, null, 2);
  }

  private _toYaml(ctx: AIContext): string {
    const lines: string[] = [
      `id: ${ctx.id}`,
      `projectId: ${ctx.projectId}`,
      `projectName: "${ctx.projectName}"`,
      `projectType: ${ctx.projectType}`,
      `version: ${ctx.version}`,
      `builtAt: "${ctx.builtAt}"`,
      `completenessScore: ${ctx.completenessScore}`,
      `isValid: ${ctx.isValid}`,
      ``,
      `health:`,
      `  overallScore: ${ctx.health.overallScore}`,
      `  grade: ${ctx.health.grade}`,
      `  architectureScore: ${ctx.health.architectureScore}`,
      `  codeStructureScore: ${ctx.health.codeStructureScore}`,
      `  dependencyScore: ${ctx.health.dependencyScore}`,
      `  securityScore: ${ctx.health.securityScore}`,
      `  deploymentReadiness: ${ctx.health.deploymentReadiness}`,
      ``,
      `languages:`,
      ...ctx.languages.map(l => `  - name: ${l.name}\n    percentage: ${l.percentage}`),
      ``,
      `frameworks:`,
      ...ctx.frameworks.map(f => `  - name: ${f.name}\n    category: ${f.category}\n    confidence: ${f.confidence}`),
      ``,
      `databases:`,
      ...ctx.databases.map(d => `  - name: ${d.name}\n    hasORM: ${d.hasORM}`),
      ``,
      `dependencies:`,
      `  total: ${ctx.dependencies.total}`,
      `  hasLockFile: ${ctx.dependencies.hasLockFile}`,
      ``,
      `security:`,
      `  hasAuthProvider: ${ctx.security.hasAuthProvider}`,
      `  authProviders: [${ctx.security.authProviders.join(", ")}]`,
      `  secretsInCode: ${ctx.security.secretsInCode}`,
      ``,
      `build:`,
      `  buildCommand: "${ctx.build.buildCommand ?? ""}"`,
      `  startCommand: "${ctx.build.startCommand ?? ""}"`,
      `  packageManager: "${ctx.build.packageManager ?? ""}"`,
      `  nodeVersion: "${ctx.build.nodeVersion ?? ""}"`,
    ];
    return lines.join("\n");
  }

  private _toMarkdown(ctx: AIContext): string {
    const sections: string[] = [
      `# AI Context — ${ctx.projectName}`,
      ``,
      `> Generated: ${ctx.builtAt} | Version: ${ctx.version} | Completeness: ${ctx.completenessScore}%`,
      ``,
      `## Project`,
      ``,
      `| Field | Value |`,
      `|-------|-------|`,
      `| Type | ${ctx.projectType} |`,
      `| Health Score | ${ctx.health.overallScore}/100 (${ctx.health.grade}) |`,
      `| Monorepo | ${ctx.architecture.isMonorepo} |`,
      `| Docker | ${ctx.architecture.hasDocker} |`,
      ``,
      `## Languages`,
      ``,
      ...ctx.languages.map(l => `- **${l.name}** — ${l.percentage}% (${l.fileCount} files)`),
      ``,
      `## Frameworks`,
      ``,
      ...ctx.frameworks.map(f => `- **${f.name}** (${f.category}) — ${f.confidence} confidence`),
      ``,
      `## Databases`,
      ``,
      ...(ctx.databases.length ? ctx.databases.map(d => `- **${d.name}**` + (d.hasORM ? ` (ORM: ${d.ormName ?? "yes"})` : "")) : ["_None detected_"]),
      ``,
      `## Security`,
      ``,
      `| Check | Status |`,
      `|-------|--------|`,
      `| Auth Provider | ${ctx.security.hasAuthProvider ? ctx.security.authProviders.join(", ") : "None"} |`,
      `| Secrets in Code | ${ctx.security.secretsInCode ? "⚠️ Yes" : "✓ No"} |`,
      `| Committed Secrets | ${ctx.security.hasEnvSecrets ? "⚠️ Yes" : "✓ No"} |`,
      ``,
      `## Build`,
      ``,
      `| Command | Value |`,
      `|---------|-------|`,
      `| Build | ${ctx.build.buildCommand ?? "_None_"} |`,
      `| Start | ${ctx.build.startCommand ?? "_None_"} |`,
      `| Dev | ${ctx.build.devCommand ?? "_None_"} |`,
      `| Package Manager | ${ctx.build.packageManager ?? "_Unknown_"} |`,
      `| Node Version | ${ctx.build.nodeVersion ?? "_Unknown_"} |`,
      ``,
      `## Dependencies`,
      ``,
      `Total: ${ctx.dependencies.total} | Lock file: ${ctx.dependencies.hasLockFile}`,
      ``,
      `## Issues`,
      ``,
      ...(ctx.issues.length
        ? ctx.issues.map(i => `- **[${i.severity.toUpperCase()}]** ${i.title}: ${i.description}`)
        : ["_No issues detected_"]),
    ];
    return sections.join("\n");
  }
}

export const contextSerializer = new ContextSerializer();
