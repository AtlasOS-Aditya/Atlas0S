/**
 * Atlas OS — Cloud Engine Interface
 *
 * Abstracts cloud infrastructure provisioning across providers.
 * Sprint 3+: Implement with ICloudProvider backends.
 */

export interface CloudEngineConfig {
  enabled: boolean;
  defaultProvider?: string;
  defaultRegion?: string;
}

export interface CloudResourceSummary {
  resourceId: string;
  type: string;
  name: string;
  provider: string;
  status: string;
}

export interface ICloudEngine {
  /** Initialize the cloud engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): CloudEngineConfig;

  /** Sprint 3+: Provision a cloud resource */
  provision(type: string, config: Record<string, unknown>): Promise<CloudResourceSummary>;

  /** Sprint 3+: List all active resources for a project */
  listResources(projectId: string): Promise<CloudResourceSummary[]>;

  /** Sprint 3+: Destroy a resource */
  terminate(resourceId: string): Promise<void>;

  /** Sprint 3+: Get monthly cost estimate for a project */
  estimateCost(projectId: string): Promise<number>;
}
