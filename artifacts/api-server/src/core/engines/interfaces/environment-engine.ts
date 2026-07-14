/**
 * Atlas OS — Environment Engine Interface
 *
 * Manages environment variables: detection, validation, secure delivery.
 * Sprint 2+: Implement with project file scanning and secrets management.
 */

export interface EnvVarSpec {
  key: string;
  required: boolean;
  description?: string;
  defaultValue?: string;
}

export interface EnvironmentValidation {
  valid: boolean;
  missing: string[];
  extra: string[];
}

export interface EnvironmentEngineConfig {
  enabled: boolean;
}

export interface IEnvironmentEngine {
  /** Initialize the environment engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): EnvironmentEngineConfig;

  /** Sprint 2+: Scan project files and detect required environment variables */
  detect(projectPath: string): Promise<EnvVarSpec[]>;

  /** Sprint 2+: Validate a set of env vars against the detected requirements */
  validate(projectId: string, vars: Record<string, string>): Promise<EnvironmentValidation>;

  /** Sprint 2+: Resolve the effective environment config for a project */
  resolve(projectId: string): Promise<Record<string, string>>;
}
