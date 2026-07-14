/**
 * Project Analyzer Plugin Interface
 * Analyzes uploaded project files to understand structure and requirements
 * Sprint 2+: Implement concrete analyzers
 */
export interface ProjectAnalysisResult {
  detectedLanguages: string[];
  detectedFrameworks: string[];
  entryPoints: string[];
  dependencies: Record<string, string>;
  buildArtifacts: string[];
  environmentVariables: string[];
  suggestedProvider?: string;
  confidence: number;
}

export interface IProjectAnalyzerPlugin {
  readonly name: string;
  readonly version: string;
  analyze(projectPath: string): Promise<ProjectAnalysisResult>;
  canAnalyze(projectPath: string): Promise<boolean>;
}
