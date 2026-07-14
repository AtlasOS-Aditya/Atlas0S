/**
 * Atlas OS — Analysis Engine Interface
 *
 * Orchestrates project analysis: framework detection, dependency scanning,
 * environment variable extraction, and build artifact identification.
 * Sprint 2+: Implement with IProjectAnalyzerPlugin providers.
 */
export interface AnalysisResult {
  projectId: string;
  analyzedAt: Date;
  detectedLanguages: string[];
  detectedFrameworks: string[];
  entryPoints: string[];
  dependencies: Record<string, string>;
  environmentVariables: string[];
  buildArtifacts: string[];
  confidence: number;
}

export interface IAnalysisEngine {
  /** Sprint 2+: Analyze project files and return structured results */
  analyze(projectId: string, projectPath: string): Promise<AnalysisResult>;

  /** Sprint 2+: Check if a project has been analyzed */
  hasAnalysis(projectId: string): Promise<boolean>;

  /** Sprint 2+: Invalidate cached analysis results */
  invalidate(projectId: string): Promise<void>;
}
