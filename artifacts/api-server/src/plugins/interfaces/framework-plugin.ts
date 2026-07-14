/**
 * Framework Plugin Interface
 * Detects and handles specific project frameworks (React, Next.js, Express, etc.)
 * Sprint 2+: Implement concrete providers
 */
export interface FrameworkDetectionResult {
  name: string;
  version?: string;
  confidence: number; // 0-1
  buildCommand?: string;
  startCommand?: string;
  outputDirectory?: string;
}

export interface IFrameworkPlugin {
  readonly name: string;
  readonly version: string;
  detect(projectPath: string): Promise<FrameworkDetectionResult | null>;
  getSupportedFrameworks(): string[];
}
