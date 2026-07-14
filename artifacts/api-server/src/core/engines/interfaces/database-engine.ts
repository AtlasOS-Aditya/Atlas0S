/**
 * Atlas OS — Database Engine Interface
 *
 * Orchestrates managed database provisioning and lifecycle.
 * Sprint 2+ will implement with IDatabaseProvider backends.
 */

export interface DatabaseEngineConfig {
  defaultProvider?: string;
  enabled: boolean;
}

export interface ProvisionedDatabase {
  instanceId: string;
  name: string;
  provider: string;
  status: "provisioning" | "available" | "stopped" | "deleting";
  connectionUrl?: string;
  projectId?: string;
  createdAt: Date;
}

export interface IDatabaseEngine {
  /** Initialize the database engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): DatabaseEngineConfig;

  /** Sprint 2+: Provision a new database for a project */
  provision(projectId: string, name: string): Promise<ProvisionedDatabase>;

  /** Sprint 2+: Get a provisioned database by instance ID */
  getInstance(instanceId: string): Promise<ProvisionedDatabase | null>;

  /** Sprint 2+: List all databases for a project */
  listByProject(projectId: string): Promise<ProvisionedDatabase[]>;

  /** Sprint 2+: Terminate a database instance */
  terminate(instanceId: string): Promise<void>;
}
