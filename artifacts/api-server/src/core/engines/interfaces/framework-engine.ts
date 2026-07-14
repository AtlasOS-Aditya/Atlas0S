/**
 * Atlas OS — Framework Engine Interface
 *
 * Detects and understands project frameworks to power analysis and deployment.
 * Sprint 2+: Implement with IFrameworkPlugin detectors.
 */
export interface FrameworkInfo {
  name: string;
  version?: string;
  confidence: number;
  buildCommand?: string;
  startCommand?: string;
  outputDirectory?: string;
}

export interface IFrameworkEngine {
  /** Sprint 2+: Detect which framework(s) are used in a project */
  detect(projectPath: string): Promise<FrameworkInfo[]>;

  /** Sprint 2+: Return the best candidate framework for a project */
  primary(projectPath: string): Promise<FrameworkInfo | null>;

  /** Sprint 2+: Return the list of supported framework names */
  supportedFrameworks(): string[];
}
