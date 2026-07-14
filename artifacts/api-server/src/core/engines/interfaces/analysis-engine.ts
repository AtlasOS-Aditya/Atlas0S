/**
 * Atlas OS — Analysis Engine Interface
 *
 * Detects project structure, languages, frameworks, and dependencies.
 * Sprint 2+: Implement with IProjectAnalyzerPlugin and IFrameworkPlugin backends.
 */

export interface AnalysisResult {
  projectId: string;
  frameworks: string[];
  languages: string[];
  dependencies: string[];
  fileCount: number;
  sizeBytes: number;
  analyzedAt: Date;
}

export interface AnalysisEngineConfig {
  enabled: boolean;
  cacheResultsFor?: number; // seconds
}

export interface IAnalysisEngine {
  /** Initialize the analysis engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): AnalysisEngineConfig;

  /** Sprint 2+: Run all configured analyzers on a project */
  analyze(projectId: string, projectPath: string): Promise<AnalysisResult>;

  /** Sprint 2+: Check if cached analysis exists for a project */
  hasAnalysis(projectId: string): Promise<boolean>;

  /** Sprint 2+: Invalidate the cached analysis for a project */
  invalidate(projectId: string): Promise<void>;
}
