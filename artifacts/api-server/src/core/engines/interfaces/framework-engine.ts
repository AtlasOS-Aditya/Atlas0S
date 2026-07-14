/**
 * Atlas OS — Framework Engine Interface
 *
 * Detects project frameworks to power analysis and build configuration.
 * Sprint 2+: Implement with IFrameworkPlugin and IFrameworkProvider backends.
 */

export interface DetectedFramework {
  id: string;
  name: string;
  version?: string;
  confidence: number; // 0.0–1.0
  buildCommand?: string;
  outputDir?: string;
}

export interface FrameworkEngineConfig {
  enabled: boolean;
}

export interface IFrameworkEngine {
  /** Initialize the framework engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): FrameworkEngineConfig;

  /** Sprint 2+: Detect all frameworks present at a path */
  detect(projectPath: string): Promise<DetectedFramework[]>;

  /** Sprint 2+: Return the highest-confidence framework at a path */
  primary(projectPath: string): Promise<DetectedFramework | null>;

  /** Sprint 2+: List all framework IDs this engine can detect */
  supportedFrameworks(): string[];
}
