/**
 * Atlas OS — Deployment Engine Interface
 *
 * Coordinates the full deployment lifecycle: build, push, health-check, rollback.
 * Sprint 3+: Implement with IDeploymentProviderPlugin and IHostingProviderPlugin backends.
 */

export interface DeploymentTarget {
  providerId: string;
  region?: string;
  environmentVariables?: Record<string, string>;
}

export interface DeploymentStatus {
  deploymentId: string;
  projectId: string;
  status: "pending" | "building" | "deploying" | "live" | "failed" | "rolled_back";
  url?: string;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
}

export interface DeploymentEngineConfig {
  enabled: boolean;
  defaultProvider?: string;
}

export interface IDeploymentEngine {
  /** Initialize the deployment engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): DeploymentEngineConfig;

  /** Sprint 3+: Deploy a project to a target provider */
  deploy(projectId: string, target: DeploymentTarget): Promise<DeploymentStatus>;

  /** Sprint 3+: Get the current status of a deployment */
  getStatus(deploymentId: string): Promise<DeploymentStatus>;

  /** Sprint 3+: Roll back a deployment to the previous version */
  rollback(deploymentId: string): Promise<void>;

  /** Sprint 3+: Tear down a live deployment */
  teardown(deploymentId: string): Promise<void>;
}
