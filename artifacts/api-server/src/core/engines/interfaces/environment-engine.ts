/**
 * Atlas OS — Environment Engine Interface
 *
 * Manages environment variables: detection, validation, and secure delivery.
 * Sprint 2+: Implement with env-var scanning and secrets vault integration.
 */
export interface EnvVariable {
  key: string;
  detected: boolean;
  required: boolean;
  description?: string;
  defaultValue?: string;
}

export interface EnvironmentConfig {
  projectId: string;
  variables: EnvVariable[];
  resolvedAt: Date;
}

export interface IEnvironmentEngine {
  /** Sprint 2+: Scan a project for required environment variables */
  detect(projectPath: string): Promise<EnvVariable[]>;

  /** Sprint 2+: Validate that all required env vars are provided */
  validate(projectId: string, provided: Record<string, string>): Promise<{ valid: boolean; missing: string[] }>;

  /** Sprint 2+: Resolve and return the effective environment for a project */
  resolve(projectId: string): Promise<EnvironmentConfig>;
}
