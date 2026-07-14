/**
 * Atlas OS — Deployment Engine Interface
 *
 * Coordinates the full deployment lifecycle: build, push, health-check.
 * Sprint 2+: Implement with IDeploymentProviderPlugin backends.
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

export interface IDeploymentEngine {
  /** Sprint 2+: Deploy a project to a target provider */
  deploy(projectId: string, target: DeploymentTarget): Promise<DeploymentStatus>;

  /** Sprint 2+: Get the current status of a deployment */
  getStatus(deploymentId: string): Promise<DeploymentStatus>;

  /** Sprint 2+: Roll back a deployment to the previous version */
  rollback(deploymentId: string): Promise<void>;

  /** Sprint 2+: Tear down a live deployment */
  teardown(deploymentId: string): Promise<void>;
}
